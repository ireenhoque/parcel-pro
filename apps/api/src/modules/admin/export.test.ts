import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Request, Response } from "express";

import { toCsv } from "../../lib/csv.js";
import { requireRole } from "../../middlewares/requireAuth.js";
import {
  ADMIN_PARCEL_CSV_HEADERS,
  ADMIN_PAYMENT_CSV_HEADERS,
  toAdminParcelCsvRow,
  toAdminPaymentCsvRow,
} from "./admin-csv.js";
import { AdminRoutes } from "./admin.route.js";
import {
  buildAdminParcelFilter,
  buildAdminPaymentFilter,
} from "./admin.service.js";

interface RouterLayer {
  name: string;
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack: Array<{ name: string }>;
  };
}

const adminStack = (AdminRoutes as unknown as { stack: RouterLayer[] }).stack;

describe("admin CSV export columns and formatting", () => {
  it("uses stable parcel export columns", () => {
    assert.deepEqual([...ADMIN_PARCEL_CSV_HEADERS], [
      "Tracking ID",
      "Sender Name",
      "Customer Email",
      "Origin Branch",
      "Destination Branch",
      "Weight (kg)",
      "Delivery Charge (BDT)",
      "Payment Method",
      "Payment Status",
      "Parcel Status",
      "Created At",
    ]);
  });

  it("uses stable payment export columns", () => {
    assert.deepEqual([...ADMIN_PAYMENT_CSV_HEADERS], [
      "Payment ID",
      "Transaction ID",
      "Tracking ID",
      "Customer Name",
      "Customer Email",
      "Customer Phone",
      "Payment Method",
      "Amount",
      "Currency",
      "Status",
      "Payment Date",
      "Created At",
    ]);
  });

  it("formats parcel date, weight, and amount values", () => {
    const csv = toCsv(ADMIN_PARCEL_CSV_HEADERS, [
      toAdminParcelCsvRow({
        trackingId: "PP-0001",
        senderName: "Asha Rahman",
        customerEmail: "asha@example.com",
        originBranch: "Dhaka Hub (DHK)",
        destinationBranch: "Chattogram Hub (CTG)",
        weightKg: 2.5,
        deliveryCharge: 160,
        paymentMode: "COD",
        paymentStatus: "COD_PENDING",
        parcelStatus: "BOOKED",
        createdAt: new Date("2026-12-13T10:20:30.000Z"),
      }),
    ]);

    assert.match(csv, /PP-0001,Asha Rahman,asha@example\.com/);
    assert.match(csv, /Dhaka Hub \(DHK\),Chattogram Hub \(CTG\),2\.5,160,COD,COD_PENDING,BOOKED/);
    assert.match(csv, /2026-12-13T10:20:30\.000Z/);
  });

  it("neutralizes formula-like user content in parcel rows", () => {
    const csv = toCsv(ADMIN_PARCEL_CSV_HEADERS, [
      toAdminParcelCsvRow({
        trackingId: "PP-0002",
        senderName: "=SUM(1,2)",
        createdAt: new Date("2026-12-13T10:20:30.000Z"),
      }),
    ]);

    assert.match(csv, /'=SUM\(1,2\)/);
  });

  it("formats payment amounts, statuses, and dates", () => {
    const csv = toCsv(ADMIN_PAYMENT_CSV_HEADERS, [
      toAdminPaymentCsvRow({
        id: "65f000000000000000000001",
        transactionId: "TXN-1001",
        trackingId: "PP-0001",
        customerName: "Asha Rahman",
        customerEmail: "asha@example.com",
        customerPhone: "01700000000",
        paymentMethod: "SSLCOMMERZ",
        amount: 160,
        currency: "BDT",
        status: "PAID",
        paidAt: new Date("2026-12-13T11:00:00.000Z"),
        createdAt: new Date("2026-12-13T10:50:00.000Z"),
      }),
    ]);

    assert.match(csv, /TXN-1001,PP-0001,Asha Rahman,asha@example\.com,01700000000/);
    assert.match(csv, /SSLCOMMERZ,160,BDT,PAID/);
    assert.match(csv, /2026-12-13T11:00:00\.000Z/);
  });
});

describe("admin CSV export filters", () => {
  it("reuses parcel list filters", () => {
    const filter = buildAdminParcelFilter({
      parcelStatus: "BOOKED",
      paymentMode: "COD",
      paymentStatus: "COD_PENDING",
      search: "PP-0001",
      from: "2026-12-01",
      to: "2026-12-13",
    });

    assert.equal(filter.parcelStatus, "BOOKED");
    assert.equal(filter.paymentMode, "COD");
    assert.equal(filter.paymentStatus, "COD_PENDING");
    assert.deepEqual(filter.trackingId, { $regex: "PP-0001", $options: "i" });
    assert.ok(filter.createdAt);
  });

  it("rejects invalid parcel filters", () => {
    assert.throws(
      () => buildAdminParcelFilter({ parcelStatus: "NOT_A_STATUS" }),
      /Invalid parcelStatus filter/
    );
    assert.throws(
      () => buildAdminParcelFilter({ from: "2026-12-31", to: "2026-01-01" }),
      /from date cannot be after to date/
    );
  });

  it("validates payment filters without pagination", async () => {
    const filter = await buildAdminPaymentFilter({ status: "PAID" });
    assert.equal(filter.status, "PAID");

    await assert.rejects(
      buildAdminPaymentFilter({ status: "NOT_A_STATUS" }),
      /Invalid payment status filter/
    );
  });
});

describe("admin CSV export authorization", () => {
  it("registers both exports behind the admin router guards", () => {
    const guards = adminStack.filter((layer) => !layer.route);
    assert.equal(guards.length, 2);
    assert.equal(guards[0].name, "requireAuth");

    for (const path of ["/parcels/export", "/payments/export"]) {
      const layer = adminStack.find((entry) => entry.route?.path === path);
      assert.ok(layer, `missing export route ${path}`);
      assert.equal(layer.route?.methods.get, true);
      assert.ok(
        adminStack.indexOf(layer) > adminStack.indexOf(guards[1]),
        `${path} must be registered after the ADMIN role guard`
      );
    }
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

    assert.deepEqual(invoke("ADMIN"), {
      nextCalled: true,
      statusCode: null,
      body: null,
    });

    const denied = invoke("CUSTOMER");
    assert.equal(denied.nextCalled, false);
    assert.equal(denied.statusCode, 403);
    assert.deepEqual(denied.body, {
      success: false,
      message: "You do not have permission",
    });
  });
});
