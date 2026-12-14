import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ObjectId, type Db } from "mongodb";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import { AdminRoutes } from "./admin.route.js";
import { AdminService } from "./admin.service.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const adminStack = (AdminRoutes as unknown as { stack: RouterLayer[] }).stack;

const httpDate = (offsetMs: number): Date => new Date(1_800_000_000_000 + offsetMs);

describe("admin dashboard", () => {
  const suiteId = `admin-dashboard-${Date.now()}`;
  let tempDb: Db;
  let emptyDb: Db;

  const originBranchId = new ObjectId();
  const destinationBranchId = new ObjectId();
  const inactiveBranchId = new ObjectId();
  const customerOneId = new ObjectId();
  const customerTwoId = new ObjectId();
  const customerThreeId = new ObjectId();
  const operatorOneId = new ObjectId();
  const operatorTwoId = new ObjectId();
  const adminId = new ObjectId();

  let latestParcelId = "";
  let latestPaymentId = "";
  let latestAuditId = "";

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.DATABASE_URL);
    }

    const client = mongoose.connection.getClient();
    tempDb = client.db(`${suiteId}-data`);
    emptyDb = client.db(`${suiteId}-empty`);

    await tempDb.collection("branches").insertMany([
      {
        _id: originBranchId,
        branchCode: "ADM-ORG",
        name: "Admin Origin",
        isActive: true,
      },
      {
        _id: destinationBranchId,
        branchCode: "ADM-DST",
        name: "Admin Destination",
        isActive: true,
      },
      {
        _id: inactiveBranchId,
        branchCode: "ADM-OFF",
        name: "Admin Inactive",
        isActive: false,
      },
    ]);

    await tempDb.collection("user").insertMany([
      {
        _id: customerOneId,
        name: "Customer One",
        email: "customer-one@example.com",
        phone: "01700000001",
        password: "secret-password",
        role: "CUSTOMER",
        status: "ACTIVE",
      },
      {
        _id: customerTwoId,
        name: "Customer Two",
        email: "customer-two@example.com",
        phone: "01700000002",
        password: "secret-password",
        role: "CUSTOMER",
        status: "SUSPENDED",
      },
      {
        _id: customerThreeId,
        name: "Customer Three",
        email: "customer-three@example.com",
        phone: "01700000003",
        password: "secret-password",
        role: "CUSTOMER",
        status: "ACTIVE",
      },
      {
        _id: operatorOneId,
        name: "Operator One",
        email: "operator-one@example.com",
        phone: "01700000004",
        password: "secret-password",
        role: "OPERATOR",
        status: "ACTIVE",
      },
      {
        _id: operatorTwoId,
        name: "Operator Two",
        email: "operator-two@example.com",
        phone: "01700000005",
        password: "secret-password",
        role: "OPERATOR",
        status: "SUSPENDED",
      },
      {
        _id: adminId,
        name: "Admin One",
        email: "admin-one@example.com",
        phone: "01700000006",
        password: "secret-password",
        role: "ADMIN",
        status: "ACTIVE",
      },
    ]);

    const parcelStatuses = [
      "BOOKED",
      "RECEIVED_AT_ORIGIN",
      "DISPATCHED",
      "RECEIVED_AT_DESTINATION",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "DELIVERY_FAILED",
      "CANCELLED",
    ];

    const parcelDocs = parcelStatuses.map((parcelStatus, index) => ({
      _id: new ObjectId(),
      trackingId: `ADM-${suiteId}-${index}`,
      customerId:
        index === parcelStatuses.length - 1
          ? customerThreeId.toHexString()
          : customerOneId.toHexString(),
      parcelStatus,
      originBranchId,
      destinationBranchId,
      sender: {
        name: "Secret Sender",
        phone: "01799999999",
        address: "secret-address",
        district: "Dhaka",
        area: "Mirpur",
      },
      receiver: {
        name: "Secret Receiver",
        phone: "01788888888",
        address: "secret-receiver-address",
        district: "Khulna",
        area: "Sonadanga",
      },
      createdAt: httpDate(index * 1000),
    }));

    await tempDb.collection("parcels").insertMany(parcelDocs);
    latestParcelId = String(parcelDocs[parcelDocs.length - 1]._id);

    const paymentDocs = [
      { status: "PAID", amount: 100 },
      { status: "PAID", amount: 250 },
      { status: "PENDING", amount: 60 },
      { status: "INITIATED", amount: 70 },
      { status: "FAILED", amount: 50 },
      { status: "EXPIRED", amount: 40 },
      { status: "CANCELLED", amount: 30 },
    ].map((payment, index) => ({
      _id: new ObjectId(),
      parcelId: parcelDocs[0]._id,
      customerId: customerOneId.toHexString(),
      transactionId: `ADM-TXN-${suiteId}-${index}`,
      amount: payment.amount,
      currency: "BDT",
      paymentMethod: "SSLCOMMERZ",
      gatewayName: "SSLCOMMERZ",
      status: payment.status,
      purpose: "PREPAID_DELIVERY_CHARGE",
      sessionKey: "secret-session-key",
      valId: "secret-val-id",
      gatewayResponse: { secret: "secret-gateway-response" },
      paidAt: payment.status === "PAID" ? httpDate(index * 1000) : null,
      createdAt: httpDate(index * 1000),
    }));

    await tempDb.collection("payments").insertMany(paymentDocs);
    latestPaymentId = String(paymentDocs[paymentDocs.length - 1]._id);

    const auditDocs = Array.from({ length: 6 }, (_, index) => ({
      _id: new ObjectId(),
      actorUserId: adminId.toHexString(),
      actorName: "Admin One",
      actorRole: "ADMIN",
      action: "USER_PROFILE_UPDATED",
      entityType: "USER",
      entityId: `entity-${index}`,
      description: `Audit event ${index}`,
      metadata: { secret: "secret-metadata" },
      ipAddress: "203.0.113.10",
      eventKey: "secret-event-key",
      createdAt: httpDate(index * 1000),
    }));

    await tempDb.collection("audit_logs").insertMany(auditDocs);
    latestAuditId = String(auditDocs[auditDocs.length - 1]._id);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await tempDb?.dropDatabase();
      await emptyDb?.dropDatabase();
    }
    await mongoose.disconnect();
  });

  it("registers GET /dashboard behind the admin router guards", () => {
    const guards = adminStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    const layer = adminStack.find((entry) => entry.route?.path === "/dashboard");
    assert.ok(layer, "missing admin dashboard route");
    assert.equal(layer.route?.methods.get, true);
    assert.ok(
      adminStack.indexOf(layer) > adminStack.indexOf(guards[1]),
      "dashboard route must be registered after the ADMIN role guard"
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

    for (const role of ["CUSTOMER", "OPERATOR"]) {
      const denied = invoke(role);
      assert.equal(denied.nextCalled, false);
      assert.equal(denied.statusCode, 403);
      assert.deepEqual(denied.body, {
        success: false,
        message: "You do not have permission",
      });
    }
  });

  it("returns accurate aggregated statistics", async () => {
    const result = await AdminService.getDashboardOverview(tempDb);

    assert.deepEqual(result.stats, {
      parcels: {
        total: 8,
        booked: 1,
        inTransit: 2,
        awaitingDelivery: 2,
        delivered: 1,
        failed: 1,
        cancelled: 1,
      },
      payments: {
        successfulAmount: 350,
        pending: 2,
        failed: 3,
      },
      operations: {
        activeCustomers: 2,
        activeOperators: 1,
        activeBranches: 2,
      },
    });
  });

  it("limits recent records to five, newest first, with safe fields", async () => {
    const result = await AdminService.getDashboardOverview(tempDb);

    assert.equal(result.recentParcels.length, 5);
    assert.equal(result.recentParcels[0].id, latestParcelId);
    assert.equal(result.recentParcels[0].customerName, "Customer Three");
    assert.equal(result.recentParcels[0].parcelStatus, "CANCELLED");
    assert.deepEqual(result.recentParcels[0].originBranch, {
      id: String(originBranchId),
      name: "Admin Origin",
      branchCode: "ADM-ORG",
    });
    assert.deepEqual(result.recentParcels[0].destinationBranch, {
      id: String(destinationBranchId),
      name: "Admin Destination",
      branchCode: "ADM-DST",
    });
    assert.ok(result.recentParcels[0].createdAt);

    assert.equal(result.recentPayments.length, 5);
    assert.equal(result.recentPayments[0].id, latestPaymentId);
    assert.equal(result.recentPayments[0].status, "CANCELLED");
    assert.equal(result.recentPayments[0].amount, 30);
    assert.equal(result.recentPayments[0].currency, "BDT");
    assert.equal(result.recentPayments[0].paymentMethod, "SSLCOMMERZ");

    assert.equal(result.recentAudit.length, 5);
    assert.equal(result.recentAudit[0].id, latestAuditId);
    assert.equal(result.recentAudit[0].actorName, "Admin One");
    assert.equal(result.recentAudit[0].actorRole, "ADMIN");
    assert.equal(result.recentAudit[0].action, "USER_PROFILE_UPDATED");
    assert.equal(result.recentAudit[0].entityType, "USER");

    const serialized = JSON.stringify(result);
    for (const forbidden of [
      "secret-password",
      "customer-one@example.com",
      "01700000001",
      "secret-address",
      "secret-receiver-address",
      "Secret Sender",
      "Secret Receiver",
      "sessionKey",
      "secret-session-key",
      "valId",
      "secret-val-id",
      "gatewayResponse",
      "secret-gateway-response",
      "metadata",
      "secret-metadata",
      "ipAddress",
      "203.0.113.10",
      "eventKey",
      "secret-event-key",
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false,
        `sensitive value ${forbidden} was exposed`
      );
    }
  });

  it("returns zero counts and empty recent lists for an empty database", async () => {
    const result = await AdminService.getDashboardOverview(emptyDb);

    assert.deepEqual(result, {
      stats: {
        parcels: {
          total: 0,
          booked: 0,
          inTransit: 0,
          awaitingDelivery: 0,
          delivered: 0,
          failed: 0,
          cancelled: 0,
        },
        payments: {
          successfulAmount: 0,
          pending: 0,
          failed: 0,
        },
        operations: {
          activeCustomers: 0,
          activeOperators: 0,
          activeBranches: 0,
        },
      },
      recentParcels: [],
      recentPayments: [],
      recentAudit: [],
    });
  });
});
