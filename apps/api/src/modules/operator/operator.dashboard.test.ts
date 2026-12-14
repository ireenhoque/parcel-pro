import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { ObjectId, type Db } from "mongodb";
import type { Request, Response } from "express";

import env from "../../config/env.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import type { AuthUser } from "../user/user.types.js";
import { OperatorRoutes } from "./operator.route.js";
import { OperatorService } from "./operator.service.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const operatorStack = (OperatorRoutes as unknown as { stack: RouterLayer[] })
  .stack;

const httpErrorStatus = (error: unknown): number | undefined =>
  (error as { statusCode?: number }).statusCode;

const contact = (label: string) => ({
  name: `Secret ${label} Sender`,
  phone: "01799999999",
  address: `secret-${label}-address`,
  district: "Dhaka",
  area: "Mirpur",
});

describe("operator dashboard", () => {
  const suiteId = `operator-dashboard-${Date.now()}`;
  let tempDb: Db;

  const branchA = new ObjectId();
  const branchB = new ObjectId();

  const now = new Date("2026-05-10T12:00:00.000Z");
  const todayDelivery = new Date(now.getTime());
  const yesterdayDelivery = new Date(now.getTime() - 36 * 60 * 60 * 1000);

  const parcelDoc = (
    id: ObjectId,
    trackingId: string,
    parcelStatus: string,
    options: {
      originBranchId?: ObjectId;
      destinationBranchId?: ObjectId;
      currentBranchId?: ObjectId | null;
      deliveryAttemptCount?: number;
      deliveredAt?: Date | null;
      createdAt?: Date;
    } = {}
  ) => ({
    _id: id,
    trackingId,
    customerId: "secret-customer-id",
    sender: contact("Parcel"),
    receiver: {
      name: "Secret Receiver",
      phone: "01788888888",
      address: "secret-receiver-address",
      district: "Khulna",
      area: "Sonadanga",
    },
    originBranchId: options.originBranchId ?? branchA,
    destinationBranchId: options.destinationBranchId ?? branchB,
    currentBranchId: options.currentBranchId ?? null,
    parcelStatus,
    deliveryAttemptCount: options.deliveryAttemptCount ?? 0,
    deliveredAt: options.deliveredAt ?? null,
    paymentStatus: "PAID",
    paidTransactionId: "secret-paid-transaction",
    totalPayable: 150,
    createdAt: options.createdAt ?? new Date("2026-05-01T00:00:00.000Z"),
  });

  const ids = {
    a1: new ObjectId(),
    a2: new ObjectId(),
    a3: new ObjectId(),
    a4: new ObjectId(),
    a5: new ObjectId(),
    a6: new ObjectId(),
    a7: new ObjectId(),
    a8: new ObjectId(),
    a9: new ObjectId(),
    a10: new ObjectId(),
    a11: new ObjectId(),
  };

  const operatorUser: AuthUser = {
    id: new ObjectId().toHexString(),
    name: "Operator One",
    email: "operator-one@example.com",
    role: "OPERATOR",
    status: "ACTIVE",
    branchId: branchA.toHexString(),
  };

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.DATABASE_URL);
    }

    tempDb = mongoose.connection.getClient().db(suiteId);

    await tempDb.collection("branches").insertMany([
      {
        _id: branchA,
        branchCode: "OP-A",
        name: "Assigned Branch",
        address: "10 Assigned Road",
        district: "Dhaka",
        area: "Mirpur",
        phone: "01711111111",
        isActive: true,
      },
      {
        _id: branchB,
        branchCode: "OP-B",
        name: "Other Branch",
        address: "20 Other Road",
        district: "Khulna",
        area: "Sonadanga",
        phone: "01722222222",
        isActive: true,
      },
    ]);

    await tempDb.collection("parcels").insertMany([
      // Assigned branch A — one parcel per bucket plus edge cases.
      parcelDoc(ids.a1, "OP-A-1-BOOKED", "BOOKED", {
        createdAt: new Date("2026-05-02T00:00:00.000Z"),
      }),
      parcelDoc(ids.a11, "OP-A-11-BOOKED-OLDER", "BOOKED", {
        createdAt: new Date("2026-05-01T00:00:00.000Z"),
      }),
      parcelDoc(ids.a2, "OP-A-2-READY", "RECEIVED_AT_ORIGIN", {
        currentBranchId: branchA,
        createdAt: new Date("2026-05-03T00:00:00.000Z"),
      }),
      parcelDoc(ids.a3, "OP-A-3-INCOMING", "DISPATCHED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchB,
      }),
      parcelDoc(ids.a4, "OP-A-4-AT-DESTINATION", "RECEIVED_AT_DESTINATION", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
      }),
      parcelDoc(ids.a5, "OP-A-5-OUT", "OUT_FOR_DELIVERY", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
      }),
      parcelDoc(ids.a6, "OP-A-6-FAILED-RETRY", "DELIVERY_FAILED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
        deliveryAttemptCount: 1,
      }),
      parcelDoc(ids.a7, "OP-A-7-FAILED-MAX", "DELIVERY_FAILED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
        deliveryAttemptCount: 3,
      }),
      parcelDoc(ids.a8, "OP-A-8-DELIVERED-TODAY", "DELIVERED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
        deliveredAt: todayDelivery,
      }),
      parcelDoc(ids.a9, "OP-A-9-DELIVERED-YESTERDAY", "DELIVERED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
        currentBranchId: branchA,
        deliveredAt: yesterdayDelivery,
      }),
      // Same-branch parcel: skips DISPATCHED and is not counted as ready to dispatch.
      parcelDoc(ids.a10, "OP-A-10-SAME-BRANCH", "RECEIVED_AT_ORIGIN", {
        originBranchId: branchA,
        destinationBranchId: branchA,
        currentBranchId: branchA,
        createdAt: new Date("2026-05-04T00:00:00.000Z"),
      }),
      // Unrelated branch B — must never appear in branch A results.
      parcelDoc(new ObjectId(), "OP-B-1-BOOKED", "BOOKED", {
        originBranchId: branchB,
        destinationBranchId: branchA,
      }),
      parcelDoc(new ObjectId(), "OP-B-2-OUT", "OUT_FOR_DELIVERY", {
        originBranchId: branchA,
        destinationBranchId: branchB,
        currentBranchId: branchB,
      }),
      parcelDoc(new ObjectId(), "OP-B-3-DELIVERED", "DELIVERED", {
        originBranchId: branchA,
        destinationBranchId: branchB,
        currentBranchId: branchB,
        deliveredAt: todayDelivery,
      }),
    ]);

    const activityDocs = Array.from({ length: 12 }, (_, index) => ({
      _id: new ObjectId(),
      parcelId: ids.a1,
      trackingId: `OP-A-ACT-${index}`,
      status: index % 2 === 0 ? "RECEIVED_AT_ORIGIN" : "DISPATCHED",
      location: "Assigned Branch (Mirpur, Dhaka)",
      note: `secret-note-${index}`,
      branchId: branchA,
      createdAt: new Date(
        new Date("2026-05-01T00:00:00.000Z").getTime() + index * 60_000
      ),
    }));

    const otherActivityDocs = Array.from({ length: 3 }, (_, index) => ({
      _id: new ObjectId(),
      parcelId: new ObjectId(),
      trackingId: `OP-B-ACT-${index}`,
      status: "DISPATCHED",
      location: "Other Branch (Sonadanga, Khulna)",
      note: "secret-other-note",
      branchId: branchB,
      createdAt: new Date(
        new Date("2026-05-09T00:00:00.000Z").getTime() + index * 60_000
      ),
    }));

    await tempDb
      .collection("tracking_histories")
      .insertMany([...activityDocs, ...otherActivityDocs]);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await tempDb?.dropDatabase();
    }
    await mongoose.disconnect();
  });

  it("registers GET /dashboard behind operator guards", () => {
    const guards = operatorStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    const layer = operatorStack.find(
      (entry) => entry.route?.path === "/dashboard"
    );
    assert.ok(layer, "missing operator dashboard route");
    assert.equal(layer.route?.methods.get, true);
    assert.ok(
      operatorStack.indexOf(layer) > operatorStack.indexOf(guards[1]),
      "dashboard route must be registered after the OPERATOR role guard"
    );
  });

  it("allows OPERATOR users and rejects other roles", () => {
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

      requireRole("OPERATOR")(
        {} as Request,
        res as unknown as Response,
        () => {
          nextCalled = true;
        }
      );

      return { nextCalled, statusCode, body };
    };

    assert.equal(invoke("OPERATOR").nextCalled, true);
    assert.equal(invoke("OPERATOR").statusCode, null);

    for (const role of ["CUSTOMER", "ADMIN"]) {
      const denied = invoke(role);
      assert.equal(denied.nextCalled, false);
      assert.equal(denied.statusCode, 403);
      assert.deepEqual(denied.body, {
        success: false,
        message: "You do not have permission",
      });
    }
  });

  it("rejects non-operator service calls", async () => {
    await assert.rejects(
      () =>
        OperatorService.getOperatorDashboard(
          { ...operatorUser, role: "CUSTOMER" },
          tempDb,
          now
        ),
      (error: unknown) => httpErrorStatus(error) === 403
    );
  });

  it("aggregates non-overlapping counts scoped to the assigned branch", async () => {
    const result = await OperatorService.getOperatorDashboard(
      operatorUser,
      tempDb,
      now
    );

    assert.equal(result.hasAssignedBranch, true);
    assert.deepEqual(result.stats, {
      awaitingOriginReceipt: 2,
      readyForDispatch: 1,
      awaitingDestinationReceipt: 1,
      outForDelivery: 1,
      failedDeliveries: 2,
      deliveredToday: 1,
    });
  });

  it("prioritizes the action queue, respects ownership, and limits records", async () => {
    const result = await OperatorService.getOperatorDashboard(
      operatorUser,
      tempDb,
      now
    );

    assert.equal(result.actionQueue.length, 8);
    assert.deepEqual(
      result.actionQueue.map((item) => item.trackingId),
      [
        "OP-A-6-FAILED-RETRY",
        "OP-A-7-FAILED-MAX",
        "OP-A-11-BOOKED-OLDER",
        "OP-A-1-BOOKED",
        "OP-A-3-INCOMING",
        "OP-A-2-READY",
        "OP-A-10-SAME-BRANCH",
        "OP-A-4-AT-DESTINATION",
      ]
    );

    // The lowest-priority eligible item is dropped by the queue limit.
    assert.equal(
      result.actionQueue.some(
        (item) => item.trackingId === "OP-A-5-OUT"
      ),
      false
    );
    // Unrelated branch parcels are never queued.
    assert.equal(
      result.actionQueue.every((item) => !item.trackingId.startsWith("OP-B-")),
      true
    );

    const retry = result.actionQueue.find(
      (item) => item.trackingId === "OP-A-6-FAILED-RETRY"
    );
    assert.ok(retry);
    assert.equal(retry.parcelStatus, "DELIVERY_FAILED");
    assert.equal(retry.nextAction, "OUT_FOR_DELIVERY");
    assert.equal(retry.requiresAdminReview, false);
    assert.equal(retry.deliveryAttemptCount, 1);
    assert.equal(retry.originBranch?.name, "Other Branch");
    assert.equal(retry.destinationBranch?.name, "Assigned Branch");

    const blocked = result.actionQueue.find(
      (item) => item.trackingId === "OP-A-7-FAILED-MAX"
    );
    assert.ok(blocked);
    assert.equal(blocked.nextAction, null);
    assert.equal(blocked.requiresAdminReview, true);

    const nextActions = new Map(
      result.actionQueue.map((item) => [item.trackingId, item.nextAction])
    );
    assert.equal(nextActions.get("OP-A-11-BOOKED-OLDER"), "RECEIVE_AT_ORIGIN");
    assert.equal(nextActions.get("OP-A-1-BOOKED"), "RECEIVE_AT_ORIGIN");
    assert.equal(nextActions.get("OP-A-3-INCOMING"), "RECEIVE_AT_DESTINATION");
    assert.equal(nextActions.get("OP-A-2-READY"), "DISPATCH");
    assert.equal(nextActions.get("OP-A-10-SAME-BRANCH"), "OUT_FOR_DELIVERY");
    assert.equal(nextActions.get("OP-A-4-AT-DESTINATION"), "OUT_FOR_DELIVERY");

    assert.deepEqual(result.actionQueue[3].originBranch, {
      id: branchA.toHexString(),
      name: "Assigned Branch",
      branchCode: "OP-A",
    });
    assert.deepEqual(result.actionQueue[3].destinationBranch, {
      id: branchB.toHexString(),
      name: "Other Branch",
      branchCode: "OP-B",
    });
  });

  it("returns ten newest branch activity entries only", async () => {
    const result = await OperatorService.getOperatorDashboard(
      operatorUser,
      tempDb,
      now
    );

    assert.equal(result.recentActivity.length, 10);
    assert.equal(result.recentActivity[0].trackingId, "OP-A-ACT-11");
    assert.equal(
      result.recentActivity[result.recentActivity.length - 1].trackingId,
      "OP-A-ACT-2"
    );
    assert.equal(
      result.recentActivity.every(
        (item) => !item.trackingId.startsWith("OP-B-")
      ),
      true
    );

    const first = result.recentActivity[0];
    assert.equal(first.parcelId, ids.a1.toHexString());
    assert.equal(first.location, "Assigned Branch (Mirpur, Dhaka)");
    assert.ok(first.createdAt);
  });

  it("excludes sensitive parcel, customer, payment, and note fields", async () => {
    const result = await OperatorService.getOperatorDashboard(
      operatorUser,
      tempDb,
      now
    );
    const serialized = JSON.stringify(result);

    for (const forbidden of [
      "secret-customer-id",
      "Secret Parcel Sender",
      "Secret Receiver",
      "01799999999",
      "01788888888",
      "secret-Parcel-address",
      "secret-receiver-address",
      "secret-paid-transaction",
      "paymentStatus",
      "sender",
      "receiver",
      "customerId",
      "secret-note",
      "secret-other-note",
    ]) {
      assert.equal(
        serialized.includes(forbidden),
        false,
        `sensitive value ${forbidden} was exposed`
      );
    }
  });

  it("handles operators without an assigned branch gracefully", async () => {
    const expected = {
      hasAssignedBranch: false,
      stats: {
        awaitingOriginReceipt: 0,
        readyForDispatch: 0,
        awaitingDestinationReceipt: 0,
        outForDelivery: 0,
        failedDeliveries: 0,
        deliveredToday: 0,
      },
      actionQueue: [],
      recentActivity: [],
    };

    assert.deepEqual(
      await OperatorService.getOperatorDashboard(
        { ...operatorUser, branchId: null },
        tempDb,
        now
      ),
      expected
    );

    assert.deepEqual(
      await OperatorService.getOperatorDashboard(
        { ...operatorUser, branchId: "not-an-object-id" },
        tempDb,
        now
      ),
      expected
    );
  });
});
