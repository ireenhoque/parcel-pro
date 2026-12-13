import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import { AuditLog } from "../audit/audit.model.js";
import { Branch } from "../branch/branch.model.js";
import type {
  ParcelCategory,
  ParcelStatus,
  PaymentMode,
  PaymentStatus,
} from "../parcel/parcel.interface.js";
import { Parcel } from "../parcel/parcel.model.js";
import { Payment } from "../payment/payment.model.js";
import type { AuthUser } from "../user/user.types.js";
import { CustomerController } from "./customer.controller.js";
import { CustomerRoutes } from "./customer.route.js";
import {
  getCustomerDashboard,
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

describe("customer dashboard", () => {
  const suffix = `dashboard-${Date.now()}`;
  const customerA = `cust-a-${suffix}`;
  const customerB = `cust-b-${suffix}`;
  const branchIds: ObjectId[] = [];
  const parcelIds: ObjectId[] = [];
  const paymentIds: ObjectId[] = [];
  let destinationBranchId = "";
  let latestParcelId = "";
  let latestPaymentId = "";

  const contact = {
    name: "Dashboard Contact",
    phone: "01700000000",
    address: "House 1, Road 1",
    district: "Dhaka",
    area: "Mirpur",
  };

  const makeParcel = (
    trackingId: string,
    customerId: string,
    parcelStatus: ParcelStatus,
    originBranchId: ObjectId,
    destinationBranchIdValue: ObjectId,
    createdAt: Date,
    paymentStatus: PaymentStatus = "UNPAID"
  ) => ({
    trackingId,
    customerId,
    sender: contact,
    receiver: contact,
    originBranchId,
    destinationBranchId: destinationBranchIdValue,
    currentBranchId: originBranchId,
    category: "PARCEL" as ParcelCategory,
    weightKg: 1,
    paymentMode: "PREPAID" as PaymentMode,
    parcelStatus,
    deliveryCharge: 60,
    codCollectionAmount: 0,
    totalPayable: 60,
    paymentStatus,
    createdAt,
  });

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.DATABASE_URL);
    }

    const [origin, destination] = await Branch.create([
      {
        branchCode: `D-ORIG-${suffix}`,
        name: "Dashboard Origin",
        address: "10 Test Road",
        district: "Dhaka",
        area: "Mirpur",
        phone: "01711111111",
        isActive: true,
      },
      {
        branchCode: `D-DEST-${suffix}`,
        name: "Dashboard Destination",
        address: "20 Test Road",
        district: "Khulna",
        area: "Sonadanga",
        phone: "01722222222",
        isActive: true,
      },
    ]);
    branchIds.push(origin._id, destination._id);
    destinationBranchId = String(destination._id);

    const base = Date.now() - 120_000;
    const statuses: ParcelStatus[] = [
      "BOOKED",
      "RECEIVED_AT_ORIGIN",
      "DISPATCHED",
      "RECEIVED_AT_DESTINATION",
      "OUT_FOR_DELIVERY",
      "DELIVERY_FAILED",
      "DELIVERED",
      "CANCELLED",
    ];

    const docs = await Parcel.insertMany(
      statuses.map((status, index) =>
        makeParcel(
          `TRK-${suffix}-${index}`,
          customerA,
          status,
          origin._id,
          destination._id,
          new Date(base + index * 1000),
          status === "DELIVERED" ? "PAID" : "UNPAID"
        )
      )
    );
    parcelIds.push(...docs.map((doc) => doc._id as ObjectId));
    latestParcelId = String(docs[docs.length - 1]._id);

    // Make recent ordering deterministic regardless of timestamp handling.
    await Promise.all(
      docs.map((doc, index) =>
        Parcel.collection.updateOne(
          { _id: doc._id },
          { $set: { createdAt: new Date(base + index * 1000) } }
        )
      )
    );

    const otherParcel = await Parcel.create(
      makeParcel(
        `TRK-${suffix}-other`,
        customerB,
        "DELIVERED",
        origin._id,
        destination._id,
        new Date(base + 30_000)
      )
    );
    parcelIds.push(otherParcel._id as ObjectId);

    const payments = await Payment.insertMany(
      Array.from({ length: 6 }, (_, index) => ({
        parcelId: docs[0]._id,
        customerId: customerA,
        transactionId: `TXN-${suffix}-${index}`,
        amount: 60 + index,
        currency: "BDT",
        paymentMethod: "SSLCOMMERZ",
        gatewayName: "SSLCOMMERZ",
        status: index % 2 === 0 ? "PAID" : "FAILED",
        purpose: "PREPAID_DELIVERY_CHARGE",
        sessionKey: `secret-session-${index}`,
        valId: `secret-val-${index}`,
        paidAt: index % 2 === 0 ? new Date(base + index * 1000) : null,
        createdAt: new Date(base + index * 1000),
      }))
    );
    paymentIds.push(...payments.map((payment) => payment._id as ObjectId));
    latestPaymentId = String(payments[payments.length - 1]._id);

    await Promise.all(
      payments.map((payment, index) =>
        Payment.collection.updateOne(
          { _id: payment._id },
          { $set: { createdAt: new Date(base + index * 1000) } }
        )
      )
    );

    const otherPayment = await Payment.create({
      parcelId: otherParcel._id,
      customerId: customerB,
      transactionId: `TXN-${suffix}-other`,
      amount: 999,
      currency: "BDT",
      paymentMethod: "SSLCOMMERZ",
      gatewayName: "SSLCOMMERZ",
      status: "PAID",
      purpose: "PREPAID_DELIVERY_CHARGE",
      createdAt: new Date(base + 30_000),
    });
    paymentIds.push(otherPayment._id as ObjectId);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await Parcel.deleteMany({ _id: { $in: parcelIds } });
      await Payment.deleteMany({ _id: { $in: paymentIds } });
      await Branch.deleteMany({ _id: { $in: branchIds } });
    }
    await mongoose.disconnect();
  });

  it("registers GET /dashboard behind the customer router guards", () => {
    const guards = routerStack.filter((layer) => !layer.route);
    const layer = routerStack.find((entry) => entry.route?.path === "/dashboard");
    assert.ok(layer, "missing customer dashboard route");
    assert.equal(layer.route?.methods.get, true);
    assert.ok(
      routerStack.indexOf(layer) > routerStack.indexOf(guards[1]),
      "dashboard route must be registered after the CUSTOMER role guard"
    );
  });

  it("returns customer-scoped aggregate counts and a limited safe recent slice", async () => {
    const result = await getCustomerDashboard(customerA);

    assert.deepEqual(result.stats, {
      totalParcels: 8,
      inTransit: 2,
      awaitingDelivery: 3,
      delivered: 1,
    });

    assert.equal(result.recentParcels.length, 5);
    assert.equal(result.recentParcels[0].id, latestParcelId);
    assert.equal(result.recentParcels[0].parcelStatus, "CANCELLED");
    assert.equal(
      result.recentParcels.some((parcel) =>
        parcel.trackingId.startsWith(`TRK-${suffix}-other`)
      ),
      false,
      "another customer's parcel was returned"
    );

    const destination = result.recentParcels[0].destinationBranch;
    assert.ok(destination);
    assert.equal(destination.id, destinationBranchId);
    assert.equal(destination.name, "Dashboard Destination");
    assert.equal(destination.district, "Khulna");
    assert.equal(destination.area, "Sonadanga");

    assert.equal(result.recentPayments.length, 5);
    assert.equal(result.recentPayments[0].id, latestPaymentId);
    assert.equal(
      result.recentPayments.some((payment) =>
        payment.transactionId.endsWith("-other")
      ),
      false,
      "another customer's payment was returned"
    );

    const serialized = JSON.stringify(result);
    for (const field of [
      "customerId",
      "sender",
      "receiver",
      "sessionKey",
      "valId",
      "gatewayResponse",
      "secret-session",
      "secret-val",
    ]) {
      assert.equal(
        serialized.includes(field),
        false,
        `sensitive field ${field} was exposed`
      );
    }
  });

  it("returns zero counts and empty recent lists for a customer with no activity", async () => {
    const result = await getCustomerDashboard(`empty-${suffix}`);

    assert.deepEqual(result, {
      stats: {
        totalParcels: 0,
        inTransit: 0,
        awaitingDelivery: 0,
        delivered: 0,
      },
      recentParcels: [],
      recentPayments: [],
    });
  });
});
