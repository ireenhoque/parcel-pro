import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import { AdminRoutes } from "../admin/admin.route.js";
import { Branch } from "../branch/branch.model.js";
import { Payment } from "../payment/payment.model.js";
import { Parcel } from "./parcel.model.js";
import { ParcelService } from "./parcel.service.js";
import { TrackingHistory } from "./tracking-history.model.js";
import type { AuthUser } from "../user/user.types.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const adminStack = (AdminRoutes as unknown as { stack: RouterLayer[] }).stack;

const contact = (label: string) => ({
  name: `${label} Name`,
  phone: "01700000000",
  address: `${label} Street 1`,
  district: "Dhaka",
  area: "Mirpur",
});

const httpErrorStatus = (error: unknown): number | undefined =>
  (error as { statusCode?: number }).statusCode;

describe("admin parcel detail", () => {
  const suiteId = `admin-parcel-detail-${Date.now()}`;

  let originBranchId: string;
  let destinationBranchId: string;
  let customerId: string;
  let operatorId: string;
  let adminId: string;
  let failedParcelId: string;
  let cancelParcelId: string;
  let deliveredParcelId: string;

  const adminUser: AuthUser = {
    id: "",
    name: "Admin One",
    email: "admin-one@example.com",
    role: "ADMIN",
    status: "ACTIVE",
  };

  before(async () => {
    const databaseUrl = new URL(env.DATABASE_URL);
    databaseUrl.pathname = `/${suiteId}`;
    await mongoose.connect(databaseUrl.toString());

    customerId = new ObjectId().toHexString();
    operatorId = new ObjectId().toHexString();
    adminId = new ObjectId().toHexString();
    adminUser.id = adminId;

    const db = mongoose.connection.getClient().db();
    const users = db.collection("user");
    await users.insertMany([
      {
        _id: new ObjectId(customerId),
        name: "Customer One",
        email: "customer-one@example.com",
        phone: "01711111111",
        password: "secret-password",
        role: "CUSTOMER",
        status: "ACTIVE",
      },
      {
        _id: new ObjectId(operatorId),
        name: "Operator One",
        email: "operator-one@example.com",
        phone: "01722222222",
        password: "secret-password",
        role: "OPERATOR",
        status: "ACTIVE",
      },
      {
        _id: new ObjectId(adminId),
        name: "Admin One",
        email: "admin-one@example.com",
        phone: "01733333333",
        password: "secret-password",
        role: "ADMIN",
        status: "ACTIVE",
      },
    ]);

    const suffix = String(Date.now()).slice(-6);
    const [origin, destination] = await Branch.create([
      {
        branchCode: `ADO-${suffix}`,
        name: "Admin Detail Origin",
        address: "Origin Road 1",
        district: "Dhaka",
        area: "Mirpur",
        phone: "01744444444",
        isActive: true,
      },
      {
        branchCode: `ADD-${suffix}`,
        name: "Admin Detail Destination",
        address: "Destination Road 1",
        district: "Khulna",
        area: "Sonadanga",
        phone: "01755555555",
        isActive: true,
      },
    ]);
    originBranchId = String(origin._id);
    destinationBranchId = String(destination._id);

    const failedBase = {
      customerId,
      sender: contact("Sender"),
      receiver: contact("Receiver"),
      originBranchId,
      destinationBranchId,
      currentBranchId: destinationBranchId,
      category: "PARCEL" as const,
      description: "Fragile electronics",
      weightKg: 2.5,
      declaredValue: 1500,
      deliveryInstructions: "Call before delivery",
      deliveryCharge: 100,
      totalPayable: 100,
    };

    const [failedParcel, cancelParcel, deliveredParcel] = await Parcel.create([
      {
        ...failedBase,
        trackingId: `ADM-DETAIL-${suffix}-FAILED`,
        paymentMode: "PREPAID",
        parcelStatus: "DELIVERY_FAILED",
        paymentStatus: "PAID",
        codCollectionAmount: 0,
        deliveryAttemptCount: 3,
        paidAt: new Date("2026-01-02T10:00:00.000Z"),
        paidTransactionId: "ADM-PAID-TXN",
      },
      {
        ...failedBase,
        trackingId: `ADM-DETAIL-${suffix}-CANCEL`,
        paymentMode: "PREPAID",
        parcelStatus: "DELIVERY_FAILED",
        paymentStatus: "PAID",
        codCollectionAmount: 0,
        deliveryAttemptCount: 3,
        paidAt: new Date("2026-01-02T10:00:00.000Z"),
        paidTransactionId: "ADM-PAID-TXN-2",
      },
      {
        ...failedBase,
        trackingId: `ADM-DETAIL-${suffix}-DELIVERED`,
        paymentMode: "COD",
        parcelStatus: "DELIVERED",
        paymentStatus: "COD_COLLECTED",
        codCollectionAmount: 500,
        totalPayable: 600,
        codCollectedAmount: 500,
        deliveryAttemptCount: 1,
        deliveredAt: new Date("2026-01-05T10:00:00.000Z"),
      },
    ]);

    failedParcelId = String(failedParcel._id);
    cancelParcelId = String(cancelParcel._id);
    deliveredParcelId = String(deliveredParcel._id);

    await TrackingHistory.create([
      {
        parcelId: failedParcel._id,
        trackingId: failedParcel.trackingId,
        status: "BOOKED",
        note: "",
        location: "Booking portal",
        actorUserId: customerId,
        actorRole: "CUSTOMER",
        isPublic: true,
        createdAt: new Date("2026-01-01T09:00:00.000Z"),
      },
      {
        parcelId: failedParcel._id,
        trackingId: failedParcel.trackingId,
        status: "OUT_FOR_DELIVERY",
        note: "Courier assigned",
        location: "Admin Detail Destination (Sonadanga, Khulna)",
        branchId: destinationBranchId,
        actorUserId: operatorId,
        actorRole: "OPERATOR",
        isPublic: true,
        createdAt: new Date("2026-01-03T09:00:00.000Z"),
      },
      {
        parcelId: failedParcel._id,
        trackingId: failedParcel.trackingId,
        status: "DELIVERY_FAILED",
        note: "Receiver refused delivery. Attempt 3/3. Max attempts reached; admin review required.",
        location: "Admin Detail Destination (Sonadanga, Khulna)",
        branchId: destinationBranchId,
        actorUserId: operatorId,
        actorRole: "OPERATOR",
        isPublic: true,
        createdAt: new Date("2026-01-04T09:00:00.000Z"),
      },
    ]);

    await Payment.create([
      {
        parcelId: failedParcel._id,
        customerId,
        transactionId: "ADM-PAID-TXN",
        gatewayTransactionId: "gateway-internal-id",
        valId: "secret-val-id",
        sessionKey: "secret-session-key",
        amount: 100,
        currency: "BDT",
        paymentMethod: "SSLCOMMERZ",
        gatewayName: "SSLCOMMERZ",
        status: "PAID",
        purpose: "PREPAID_DELIVERY_CHARGE",
        gatewayResponse: { secret: "secret-gateway-response" },
        paidAt: new Date("2026-01-02T10:00:00.000Z"),
        parcelSyncedAt: new Date("2026-01-02T10:01:00.000Z"),
        createdAt: new Date("2026-01-02T10:00:00.000Z"),
      },
      {
        parcelId: failedParcel._id,
        customerId,
        transactionId: "ADM-FAILED-TXN",
        gatewayTransactionId: "gateway-internal-id-2",
        valId: "secret-val-id-2",
        sessionKey: "secret-session-key-2",
        amount: 100,
        currency: "BDT",
        paymentMethod: "SSLCOMMERZ",
        gatewayName: "SSLCOMMERZ",
        status: "FAILED",
        purpose: "PREPAID_DELIVERY_CHARGE",
        gatewayResponse: { secret: "secret-gateway-response-2" },
        failureReason: "Rejected by gateway",
        paidAt: null,
        parcelSyncedAt: null,
        createdAt: new Date("2026-01-03T10:00:00.000Z"),
      },
    ]);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  it("registers GET /parcels/:id behind the admin router guards", () => {
    const guards = adminStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    const layer = adminStack.find((entry) => entry.route?.path === "/parcels/:id");
    assert.ok(layer, "missing admin parcel detail route");
    assert.equal(layer.route?.methods.get, true);
    assert.ok(
      adminStack.indexOf(layer) > adminStack.indexOf(guards[1]),
      "parcel detail route must be registered after the ADMIN role guard"
    );

    const exportLayer = adminStack.find(
      (entry) => entry.route?.path === "/parcels/export"
    );
    assert.ok(exportLayer);
    assert.ok(
      adminStack.indexOf(exportLayer) < adminStack.indexOf(layer),
      "the export route must be registered before the :id route"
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

  it("returns a complete safe parcel detail for administrative review", async () => {
    const result = await ParcelService.getAdminParcelDetailView(failedParcelId);

    assert.equal(result.parcel.id, failedParcelId);
    assert.equal(result.parcel.trackingId.includes("FAILED"), true);
    assert.equal(result.parcel.parcelStatus, "DELIVERY_FAILED");
    assert.equal(result.parcel.category, "PARCEL");
    assert.equal(result.parcel.weightKg, 2.5);
    assert.equal(result.parcel.description, "Fragile electronics");
    assert.equal(result.parcel.deliveryInstructions, "Call before delivery");
    assert.equal(result.parcel.deliveryCharge, 100);
    assert.equal(result.parcel.codCollectionAmount, 0);
    assert.equal(result.parcel.totalPayable, 100);
    assert.equal(result.parcel.deliveryAttemptCount, 3);
    assert.ok(result.parcel.createdAt);

    assert.equal(result.parcel.sender.name, "Sender Name");
    assert.equal(result.parcel.receiver.name, "Receiver Name");
    assert.equal(result.parcel.receiver.district, "Dhaka");

    assert.equal(result.parcel.customer?.name, "Customer One");
    assert.equal(result.parcel.customer?.email, "customer-one@example.com");
    assert.equal(result.parcel.customer?.phone, "01711111111");
    assert.equal(result.parcel.customer?.status, "ACTIVE");

    assert.equal(result.parcel.originBranch?.name, "Admin Detail Origin");
    assert.equal(result.parcel.destinationBranch?.name, "Admin Detail Destination");
    assert.equal(result.parcel.destinationBranch?.district, "Khulna");
    assert.equal(result.parcel.currentBranch?.name, "Admin Detail Destination");

    assert.deepEqual(result.actions, {
      canCancel: true,
      canReturnToBranch: true,
    });

    assert.equal(result.parcel.failure.attemptCount, 3);
    assert.equal(result.parcel.failure.maxAttempts, 3);
    assert.equal(
      result.parcel.failure.lastNote,
      "Receiver refused delivery. Attempt 3/3. Max attempts reached; admin review required."
    );
    assert.equal(result.parcel.failure.lastLocation, "Admin Detail Destination (Sonadanga, Khulna)");
    assert.ok(result.parcel.failure.lastFailedAt);

    assert.deepEqual(result.parcel.resolution, {
      cancelledAt: null,
      cancelReason: null,
      cancelledBy: null,
    });

    assert.deepEqual(result.paymentSummary, {
      gatewayPaymentCount: 2,
      paidCount: 1,
      failedCount: 1,
      totalPaidAmount: 100,
      recentStatus: "FAILED",
    });

    assert.equal(result.payments.length, 2);
    const paid = result.payments.find((payment) => payment.status === "PAID");
    assert.ok(paid);
    assert.equal(paid.transactionId, "ADM-PAID-TXN");
    assert.equal(paid.amount, 100);
    assert.equal(paid.currency, "BDT");
    assert.equal(paid.paymentMethod, "SSLCOMMERZ");
  });

  it("returns chronological history with branch and actor context", async () => {
    const result = await ParcelService.getAdminParcelDetailView(failedParcelId);

    assert.deepEqual(
      result.history.map((entry) => entry.status),
      ["BOOKED", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"]
    );

    assert.equal(result.history[0].actor?.name, "Customer One");
    assert.equal(result.history[0].actorRole, "CUSTOMER");

    assert.equal(result.history[2].actor?.name, "Operator One");
    assert.equal(result.history[2].actorRole, "OPERATOR");
    assert.equal(result.history[2].branch?.name, "Admin Detail Destination");
    assert.equal(result.history[2].branch?.branchCode.startsWith("ADD-"), true);
    assert.equal(result.history[2].location, "Admin Detail Destination (Sonadanga, Khulna)");
    assert.equal(result.history[2].isPublic, true);
    assert.ok(result.history[2].createdAt);

    const previous = new Date(result.history[0].createdAt ?? 0).getTime();
    const next = new Date(result.history[1].createdAt ?? 0).getTime();
    assert.ok(previous < next);
  });

  it("never serializes payment credentials, secrets, or password data", async () => {
    const result = await ParcelService.getAdminParcelDetailView(failedParcelId);
    const serialized = JSON.stringify(result);

    for (const forbidden of [
      "secret-password",
      "sessionKey",
      "secret-session-key",
      "valId",
      "secret-val-id",
      "gatewayResponse",
      "secret-gateway-response",
      "gatewayTransactionId",
      "gateway-internal-id",
      "parcelSyncedAt",
      "password",
      "session",
      "operator-one@example.com",
      "01722222222",
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false,
        `sensitive value ${forbidden} was exposed`
      );
    }

    const historyActors = result.history
      .map((entry) => entry.actor)
      .filter((actor): actor is { id: string; name: string } => actor !== null);
    assert.ok(historyActors.length > 0);
    for (const actor of historyActors) {
      assert.deepEqual(Object.keys(actor).sort(), ["id", "name"]);
    }
  });

  it("reports no administrative actions for a delivered parcel", async () => {
    const result = await ParcelService.getAdminParcelDetailView(deliveredParcelId);

    assert.deepEqual(result.actions, {
      canCancel: false,
      canReturnToBranch: false,
    });
    assert.equal(result.parcel.codCollectedAmount, 500);
    assert.equal(result.paymentSummary.gatewayPaymentCount, 0);
    assert.equal(result.payments.length, 0);
    assert.equal(result.parcel.failure.lastFailedAt, null);
  });

  it("rejects invalid and missing parcel ids", async () => {
    await assert.rejects(
      () => ParcelService.getAdminParcelDetailView("not-an-object-id"),
      (error: unknown) => httpErrorStatus(error) === 400
    );

    await assert.rejects(
      () => ParcelService.getAdminParcelDetailView(new ObjectId().toHexString()),
      (error: unknown) => httpErrorStatus(error) === 404
    );
  });

  it("keeps the existing return-to-branch resolution functional", async () => {
    const updated = await ParcelService.adminResolveFailedParcel(
      adminUser,
      failedParcelId,
      { action: "RETURN_TO_BRANCH", note: "Hold at destination for pickup" }
    );

    assert.equal(updated.parcelStatus, "RECEIVED_AT_DESTINATION");

    const result = await ParcelService.getAdminParcelDetailView(failedParcelId);
    assert.deepEqual(result.actions, {
      canCancel: true,
      canReturnToBranch: false,
    });
    assert.equal(result.parcel.parcelStatus, "RECEIVED_AT_DESTINATION");
    assert.equal(result.parcel.currentBranch?.name, "Admin Detail Destination");

    const last = result.history[result.history.length - 1];
    assert.equal(last.status, "RECEIVED_AT_DESTINATION");
    assert.equal(last.actorRole, "ADMIN");
    assert.equal(last.actor?.name, "Admin One");
    assert.equal(last.note, "Hold at destination for pickup");
  });

  it("keeps the existing cancel resolution functional and exposes its audit trail", async () => {
    const updated = await ParcelService.adminResolveFailedParcel(
      adminUser,
      cancelParcelId,
      { action: "CANCEL", note: "Fraud suspected" }
    );

    assert.equal(updated.parcelStatus, "CANCELLED");

    const result = await ParcelService.getAdminParcelDetailView(cancelParcelId);
    assert.deepEqual(result.actions, {
      canCancel: false,
      canReturnToBranch: false,
    });
    assert.equal(result.parcel.parcelStatus, "CANCELLED");
    assert.equal(result.parcel.resolution.cancelReason, "Fraud suspected");
    assert.equal(result.parcel.resolution.cancelledBy?.name, "Admin One");
    assert.ok(result.parcel.resolution.cancelledAt);

    const last = result.history[result.history.length - 1];
    assert.equal(last.status, "CANCELLED");
    assert.equal(last.actorRole, "ADMIN");
    assert.equal(last.note, "Fraud suspected");
  });
});
