import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import { AuditLog } from "../audit/audit.model.js";
import type { AuthUser } from "../user/user.types.js";
import { CustomerController } from "./customer.controller.js";
import { CustomerRoutes } from "./customer.route.js";
import {
  parseCustomerProfileUpdate,
  updateCustomerProfile,
} from "./customer.service.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const routerStack = (CustomerRoutes as unknown as { stack: RouterLayer[] }).stack;

const usersCollection = () => mongoose.connection.getClient().db().collection("user");

const httpStatus = (error: unknown): number | undefined =>
  (error as { statusCode?: number } | undefined)?.statusCode;

describe("customer profile validation", () => {
  it("normalizes names and accepts common Bangladeshi phone formats", () => {
    assert.deepEqual(
      parseCustomerProfileUpdate({
        name: "  Asha   Rahman ",
        phone: "+880 1712-345678",
      }),
      { name: "Asha Rahman", phone: "01712345678" }
    );

    assert.equal(
      parseCustomerProfileUpdate({ phone: "8801812345678" }).phone,
      "01812345678"
    );
    assert.equal(
      parseCustomerProfileUpdate({ phone: "01912345678" }).phone,
      "01912345678"
    );
    assert.equal(
      parseCustomerProfileUpdate({ phone: "01312345678" }).phone,
      "01312345678"
    );
  });

  it("accepts a single allowed field and emits only allow-listed keys", () => {
    const parsed = parseCustomerProfileUpdate({ name: "Asha" });
    assert.deepEqual(Object.keys(parsed), ["name"]);
    assert.equal(parsed.name, "Asha");
  });

  it("rejects empty, malformed, and non-string values", () => {
    assert.throws(() => parseCustomerProfileUpdate({}), /At least one/);
    assert.throws(
      () => parseCustomerProfileUpdate({ name: "   " }),
      /name is required/
    );
    assert.throws(
      () => parseCustomerProfileUpdate({ name: 42 }),
      /name must be a string/
    );
    assert.throws(
      () => parseCustomerProfileUpdate({ name: "x".repeat(121) }),
      /at most 120 characters/
    );
    assert.throws(
      () => parseCustomerProfileUpdate({ phone: "" }),
      /phone is required/
    );
    assert.throws(
      () => parseCustomerProfileUpdate({ phone: "12345" }),
      /valid Bangladeshi mobile number/
    );
    assert.throws(
      () => parseCustomerProfileUpdate({ phone: "02712345678" }),
      /valid Bangladeshi mobile number/
    );
    assert.throws(
      () => parseCustomerProfileUpdate(null),
      /Request body is required/
    );
    assert.throws(
      () => parseCustomerProfileUpdate([]),
      /Request body is required/
    );
  });

  it("rejects every protected field instead of silently ignoring it", () => {
    for (const field of [
      "email",
      "role",
      "status",
      "employeeId",
      "branchId",
      "password",
      "userId",
    ]) {
      assert.throws(
        () => parseCustomerProfileUpdate({ name: "Asha", [field]: "x" }),
        /Only name and phone can be updated/,
        `protected field ${field} was not rejected`
      );
    }

    assert.throws(
      () => parseCustomerProfileUpdate({ role: "ADMIN" }),
      /Only name and phone can be updated/
    );
  });
});

describe("customer profile authorization", () => {
  it("registers PATCH /me behind the customer router guards", () => {
    const guards = routerStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    const layer = routerStack.find((entry) => entry.route?.path === "/me");
    assert.ok(layer, "missing customer profile route");
    assert.equal(layer.route?.methods.patch, true);
    assert.ok(
      routerStack.indexOf(layer) > routerStack.indexOf(guards[1]),
      "profile route must be registered after the CUSTOMER role guard"
    );
  });

  it("allows CUSTOMER users and rejects operator/admin roles", () => {
    const invoke = (role: string) => {
      let nextCalled = false;
      let statusCode: number | null = null;
      let body: unknown = null;

      const res = {
        locals: { user: { role } },
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: unknown) {
          body = payload;
          return this;
        },
      };

      requireRole("CUSTOMER")(
        {} as Request,
        res as unknown as Response,
        () => {
          nextCalled = true;
        }
      );

      return { nextCalled, statusCode, body };
    };

    assert.equal(invoke("CUSTOMER").nextCalled, true);
    assert.equal(invoke("CUSTOMER").statusCode, null);

    for (const role of ["OPERATOR", "ADMIN"]) {
      const denied = invoke(role);
      assert.equal(denied.nextCalled, false);
      assert.equal(denied.statusCode, 403);
      assert.deepEqual(denied.body, {
        success: false,
        message: "You do not have permission",
      });
    }
  });
});

describe("customer profile persistence", () => {
  const suffix = `profile-${Date.now()}`;
  const customerId = new ObjectId();
  const operatorId = new ObjectId();
  const customerEmail = `${suffix}@example.com`;

  const actor: AuthUser = {
    id: customerId.toHexString(),
    name: "Session Actor",
    email: customerEmail,
    role: "CUSTOMER",
    status: "ACTIVE",
  };

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.DATABASE_URL);
    }

    await usersCollection().insertMany([
      {
        _id: customerId,
        name: "Original Name",
        email: customerEmail,
        role: "CUSTOMER",
        phone: "01700000000",
        employeeId: null,
        branchId: null,
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        _id: operatorId,
        name: "Operator User",
        email: `${suffix}-op@example.com`,
        role: "OPERATOR",
        phone: "01711111111",
        employeeId: `EMP-${suffix}`,
        branchId: null,
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await usersCollection().deleteMany({ _id: { $in: [customerId, operatorId] } });
      await AuditLog.deleteMany({
        $or: [
          { actorUserId: { $in: [customerId.toHexString(), operatorId.toHexString()] } },
          { entityId: { $in: [customerId.toHexString(), operatorId.toHexString()] } },
        ],
      });
    }
    await mongoose.disconnect();
  });

  const invokeUpdate = async (body: unknown, user: AuthUser = actor) => {
    const req = {
      body,
      ip: "127.0.0.1",
      socket: {},
    } as unknown as Request;

    const res = {
      locals: { user },
      statusCode: 0,
      body: null as unknown,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: unknown) {
        this.body = payload;
        return this;
      },
    };

    let nextError: unknown = null;
    await CustomerController.updateMyProfile(
      req,
      res as unknown as Response,
      (error?: unknown) => {
        nextError = error;
      }
    );

    return { res, nextError };
  };

  it("updates name and phone, leaves protected fields untouched, and audits field names only", async () => {
    const { res, nextError } = await invokeUpdate({
      name: "Updated Name",
      phone: "+880 1812345678",
    });

    assert.equal(nextError, null);
    assert.equal(res.statusCode, 200);

    const data = (res.body as { data: AuthUser }).data;
    assert.equal(data.name, "Updated Name");
    assert.equal(data.phone, "01812345678");
    assert.equal(data.email, customerEmail);
    assert.equal(data.role, "CUSTOMER");
    assert.equal(data.status, "ACTIVE");
    assert.equal(data.employeeId, null);
    assert.equal(data.branchId, null);

    const stored = await usersCollection().findOne({ _id: customerId });
    assert.ok(stored);
    assert.equal(stored.name, "Updated Name");
    assert.equal(stored.phone, "01812345678");
    assert.equal(stored.email, customerEmail);
    assert.equal(stored.role, "CUSTOMER");
    assert.equal(stored.status, "ACTIVE");
    assert.equal(stored.employeeId, null);
    assert.equal(stored.branchId, null);

    const audit = await AuditLog.findOne({
      action: "USER_PROFILE_UPDATED",
      entityId: customerId.toHexString(),
    }).lean();
    assert.ok(audit, "profile update audit record was not written");
    assert.equal(audit.actorUserId, customerId.toHexString());
    assert.equal(audit.actorRole, "CUSTOMER");
    assert.equal(audit.entityType, "USER");
    assert.equal(audit.metadata?.changedFields, "name, phone");

    const serialized = JSON.stringify(audit);
    assert.equal(serialized.includes("Updated Name"), false);
    assert.equal(serialized.includes("01812345678"), false);
  });

  it("does not write an audit record when nothing actually changes", async () => {
    const beforeCount = await AuditLog.countDocuments({
      action: "USER_PROFILE_UPDATED",
      entityId: customerId.toHexString(),
    });

    const { res, nextError } = await invokeUpdate({
      name: "Updated Name",
      phone: "01812345678",
    });

    assert.equal(nextError, null);
    assert.equal(res.statusCode, 200);

    const afterCount = await AuditLog.countDocuments({
      action: "USER_PROFILE_UPDATED",
      entityId: customerId.toHexString(),
    });
    assert.equal(afterCount, beforeCount);
  });

  it("rejects protected-field mass assignment without changing the database", async () => {
    const { nextError } = await invokeUpdate({
      name: "Hacked Name",
      role: "ADMIN",
      status: "SUSPENDED",
      email: "hacked@example.com",
    });

    assert.equal(httpStatus(nextError), 400);
    assert.match((nextError as Error).message, /Only name and phone/);

    const stored = await usersCollection().findOne({ _id: customerId });
    assert.ok(stored);
    assert.equal(stored.name, "Updated Name");
    assert.equal(stored.role, "CUSTOMER");
    assert.equal(stored.status, "ACTIVE");
    assert.equal(stored.email, customerEmail);
  });

  it("rejects non-customer accounts at the service layer", async () => {
    await assert.rejects(
      () => updateCustomerProfile(operatorId.toHexString(), { name: "Nope" }),
      (error: unknown) => {
        assert.equal(httpStatus(error), 403);
        assert.match((error as Error).message, /customer accounts only/);
        return true;
      }
    );

    const stored = await usersCollection().findOne({ _id: operatorId });
    assert.ok(stored);
    assert.equal(stored.name, "Operator User");
  });
});
