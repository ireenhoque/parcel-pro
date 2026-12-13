import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import { AdminRoutes } from "../admin/admin.route.js";
import { Branch } from "../branch/branch.model.js";
import { BranchController } from "../branch/branch.controller.js";
import type { AuthUser } from "../user/user.types.js";
import { AuditLog } from "./audit.model.js";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
} from "./audit.types.js";
import {
  buildAuditLogFilter,
  listAuditLogs,
  recordAudit,
  sanitizeAuditMetadata,
} from "./audit.service.js";
import {
  paymentCompletedEvent,
  paymentFailedEvent,
  userStatusChangedEvent,
} from "./audit.events.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const adminStack = (AdminRoutes as unknown as { stack: RouterLayer[] }).stack;

describe("audit metadata safety", () => {
  it("drops secret-looking keys and nested request data", () => {
    const metadata = sanitizeAuditMetadata({
      branchId: "65f000000000000000000001",
      amount: 120,
      isActive: true,
      empty: null,
      password: "should-not-be-stored",
      sessionToken: "session-secret",
      store_passwd: "gateway-secret",
      cardNumber: "4111111111111111",
      nested: { token: "nested-secret" },
      body: { raw: "request-body" },
    });

    assert.deepEqual(Object.keys(metadata).sort(), [
      "amount",
      "branchId",
      "empty",
      "isActive",
    ]);
  });

  it("truncates long strings and caps the number of keys", () => {
    const long = "x".repeat(400);
    const metadata = sanitizeAuditMetadata({ note: long });

    assert.equal(metadata.note, "x".repeat(300));

    const many = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`field${index}`, index])
    );
    assert.equal(Object.keys(sanitizeAuditMetadata(many)).length, 25);
  });

  it("drops non-finite numbers and unsupported values", () => {
    const metadata = sanitizeAuditMetadata({
      finite: 1,
      infinite: Number.POSITIVE_INFINITY,
      array: [1, 2, 3],
      fn: () => undefined,
    });

    assert.deepEqual(metadata, { finite: 1 });
  });
});

describe("audit event builders", () => {
  it("maps user status changes to the correct actions", () => {
    const suspended = userStatusChangedEvent({
      id: "user-1",
      name: "Asha",
      role: "OPERATOR",
      status: "SUSPENDED",
    });
    assert.equal(suspended.action, "USER_SUSPENDED");
    assert.equal(suspended.entityType, "USER");
    assert.equal(suspended.metadata?.status, "SUSPENDED");

    const reactivated = userStatusChangedEvent({
      id: "user-1",
      name: "Asha",
      role: "OPERATOR",
      status: "ACTIVE",
    });
    assert.equal(reactivated.action, "USER_REACTIVATED");
  });

  it("uses stable idempotency keys for payment events", () => {
    const completed = paymentCompletedEvent({
      paymentId: "payment-1",
      transactionId: "TXN-1",
      amount: 160,
      currency: "BDT",
    });
    assert.equal(completed.action, "PAYMENT_COMPLETED");
    assert.equal(completed.eventKey, "payment-completed:payment-1");

    const failed = paymentFailedEvent(
      { paymentId: "payment-1", transactionId: "TXN-1" },
      "FAILED"
    );
    assert.equal(failed.action, "PAYMENT_FAILED");
    assert.equal(failed.eventKey, "payment-failed:payment-1");

    const cancelled = paymentFailedEvent(
      { paymentId: "payment-1", transactionId: "TXN-1" },
      "CANCELLED"
    );
    assert.equal(cancelled.action, "PAYMENT_CANCELLED");
  });
});

describe("audit filters", () => {
  it("accepts the documented action and entity filters", () => {
    const filter = buildAuditLogFilter({
      actor: "admin@example.com",
      action: "USER_SUSPENDED",
      entityType: "USER",
      entityId: "user-1",
      from: "2026-01-01",
      to: "2026-01-31",
    });

    assert.ok(Array.isArray(filter.$and));
  });

  it("rejects unknown actions, unknown entity types, and inverted dates", () => {
    assert.throws(
      () => buildAuditLogFilter({ action: "NOT_AN_ACTION" }),
      /action filter is not a recognized audit action/
    );
    assert.throws(
      () => buildAuditLogFilter({ entityType: "INVOICE" }),
      /entityType filter is not recognized/
    );
    assert.throws(
      () => buildAuditLogFilter({ from: "2026-12-31", to: "2026-01-01" }),
      /from date cannot be after to date/
    );
  });

  it("keeps every recorded action in the supported action list", () => {
    for (const action of [
      "USER_OPERATOR_CREATED",
      "USER_SUSPENDED",
      "USER_REACTIVATED",
      "USER_BRANCH_REASSIGNED",
      "USER_PROFILE_UPDATED",
      "BRANCH_CREATED",
      "BRANCH_UPDATED",
      "BRANCH_ACTIVATED",
      "BRANCH_DEACTIVATED",
      "PRICING_UPDATED",
      "PARCEL_CANCELLED",
      "PARCEL_DELIVERY_FAILED",
      "PAYMENT_COMPLETED",
      "PAYMENT_FAILED",
      "PAYMENT_CANCELLED",
    ]) {
      assert.ok(
        (AUDIT_ACTIONS as readonly string[]).includes(action),
        `missing audit action ${action}`
      );
    }
    assert.deepEqual([...AUDIT_ENTITY_TYPES], [
      "USER",
      "BRANCH",
      "PRICING",
      "PARCEL",
      "PAYMENT",
    ]);
  });
});

describe("audit log authorization", () => {
  it("registers the list endpoint behind the admin router guards", () => {
    const guards = adminStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    const layer = adminStack.find(
      (entry) => entry.route?.path === "/audit-logs"
    );
    assert.ok(layer, "missing audit log route");
    assert.equal(layer.route?.methods.get, true);
    assert.ok(
      adminStack.indexOf(layer) > adminStack.indexOf(guards[1]),
      "audit log route must be registered after the ADMIN role guard"
    );
  });

  it("allows ADMIN users and rejects other roles", () => {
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

      requireRole("ADMIN")(
        {} as Request,
        res as unknown as Response,
        () => {
          nextCalled = true;
        }
      );

      return { nextCalled, statusCode, body };
    };

    assert.equal(invoke("ADMIN").nextCalled, true);
    assert.equal(invoke("ADMIN").statusCode, null);

    const denied = invoke("OPERATOR");
    assert.equal(denied.nextCalled, false);
    assert.equal(denied.statusCode, 403);
    assert.deepEqual(denied.body, {
      success: false,
      message: "You do not have permission",
    });
  });
});

describe("audit log persistence", () => {
  const suffix = `audit-${Date.now()}`;
  const actor: AuthUser = {
    id: `${suffix}-admin`,
    name: "Audit Test Admin",
    email: `${suffix}@example.com`,
    role: "ADMIN",
    status: "ACTIVE",
  };

  let createdBranchId = "";

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.DATABASE_URL);
    }
  });

  after(async () => {
    if (createdBranchId && mongoose.connection.readyState === 1) {
      await Branch.deleteOne({ _id: createdBranchId });
    }
    if (mongoose.connection.readyState === 1) {
      await AuditLog.deleteMany({ actorUserId: actor.id });
    }
    await mongoose.disconnect();
  });

  it("records an audited branch creation and filters it back", async () => {
    const branchCode = `AUD-${suffix.slice(-8).toUpperCase()}`;
    const req = {
      body: {
        branchCode,
        name: "Audit Test Branch",
        address: "1 Audit Road",
        district: "Dhaka",
        area: "Mirpur",
        phone: "01700000000",
      },
      ip: "127.0.0.1",
      socket: {},
    } as unknown as Request;

    const res = {
      locals: { user: actor },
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
    await BranchController.createBranch(
      req,
      res as unknown as Response,
      (error?: unknown) => {
        nextError = error;
      }
    );

    assert.equal(nextError, null);
    assert.equal(res.statusCode, 201);

    const branch = await Branch.findOne({ branchCode }).lean();
    assert.ok(branch, "branch was not created");
    createdBranchId = String(branch._id);

    const record = await AuditLog.findOne({
      action: "BRANCH_CREATED",
      entityId: createdBranchId,
    }).lean();

    assert.ok(record, "branch creation audit record was not written");
    assert.equal(record.actorUserId, actor.id);
    assert.equal(record.actorName, actor.name);
    assert.equal(record.actorRole, "ADMIN");
    assert.equal(record.entityType, "BRANCH");
    assert.equal(record.ipAddress, "127.0.0.1");

    const serialized = JSON.stringify(record);
    assert.equal(serialized.includes("01700000000"), false);
    assert.equal(serialized.includes("1 Audit Road"), false);

    const listed = await listAuditLogs({
      actor: actor.id,
      action: "BRANCH_CREATED",
      entityType: "BRANCH",
      page: 1,
      limit: 10,
    });

    assert.equal(listed.pagination.total, 1);
    assert.equal(listed.logs[0].entityId, createdBranchId);
    assert.equal(listed.logs[0].action, "BRANCH_CREATED");
    assert.equal(
      listed.logs[0].description,
      `Created branch ${branchCode}`
    );
  });

  it("never persists sensitive metadata supplied to the writer", async () => {
    await recordAudit({
      actor,
      action: "PRICING_UPDATED",
      entityType: "PRICING",
      entityId: "active",
      description: "Updated pricing configuration",
      metadata: {
        changedFields: "outsideDhakaBaseCharge",
        password: "super-secret",
        sessionToken: "session-secret",
        nested: { token: "nested-secret" },
      },
      ipAddress: "not-an-ip",
    });

    const record = await AuditLog.findOne({
      actorUserId: actor.id,
      action: "PRICING_UPDATED",
    }).lean();

    assert.ok(record);
    assert.deepEqual(record.metadata, {
      changedFields: "outsideDhakaBaseCharge",
    });
    assert.equal(record.ipAddress, null);

    const serialized = JSON.stringify(record);
    assert.equal(serialized.includes("super-secret"), false);
    assert.equal(serialized.includes("session-secret"), false);
    assert.equal(serialized.includes("nested-secret"), false);
  });
});
