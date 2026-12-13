import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import env from "../../config/env.js";
import { Branch } from "../branch/branch.model.js";
import { Parcel } from "../parcel/parcel.model.js";
import { TrackingHistory } from "../parcel/tracking-history.model.js";
import { ParcelService } from "../parcel/parcel.service.js";
import type { AuthUser } from "../user/user.types.js";
import { Payment } from "./payment.model.js";
import { PaymentService, setPaymentGatewayForTest } from "./payment.service.js";
import type { SslCommerzGateway } from "./sslcommerz.client.js";

const testSuffix = `test-${Date.now()}`;
const customerA: AuthUser = {
  id: `cust-a-${testSuffix}`,
  name: "Test Customer A",
  email: `cust-a-${testSuffix}@example.com`,
  role: "CUSTOMER",
  status: "ACTIVE",
};
const customerB: AuthUser = {
  id: `cust-b-${testSuffix}`,
  name: "Test Customer B",
  email: `cust-b-${testSuffix}@example.com`,
  role: "CUSTOMER",
  status: "ACTIVE",
};

let originBranchId = "";
let destBranchId = "";
let operatorUser: AuthUser;
const createdParcelIds: string[] = [];
const createdBranchIds: string[] = [];

const makeContact = (label: string) => ({
  name: `${label} Name`,
  phone: "01700000000",
  address: "House 1, Road 1",
  district: "Dhaka",
  area: "Mirpur",
});

async function createTestParcel(opts: {
  customerId?: string;
  paymentMode?: "PREPAID" | "COD";
  deadlineOffsetMs?: number;
}) {
  const parcel = await ParcelService.createBooking(opts.customerId ?? customerA.id, {
    sender: makeContact("Sender"),
    receiver: makeContact("Receiver"),
    originBranchId,
    destinationBranchId: destBranchId,
    category: "PARCEL",
    weightKg: 1,
    paymentMode: opts.paymentMode ?? "PREPAID",
    codCollectionAmount: opts.paymentMode === "COD" ? 200 : 0,
  });
  const id = String(parcel._id);
  createdParcelIds.push(id);

  if (opts.deadlineOffsetMs !== undefined) {
    await Parcel.updateOne(
      { _id: id },
      { $set: { paymentDeadlineAt: new Date(Date.now() + opts.deadlineOffsetMs) } }
    );
  }
  return parcel;
}

const mockSuccessGateway = (overrides?: Partial<SslCommerzGateway>): SslCommerzGateway => ({
  async initiateSession(input) {
    return {
      gatewayUrl: `https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=PAY&SESSIONKEY=sk-${input.transactionId}`,
      sessionKey: `sk-${input.transactionId}`,
    };
  },
  async validateTransaction(valId) {
    const payment = await Payment.findOne({ transactionId: valId.replace(/^VAL-/, "") });
    return {
      status: "VALID",
      tran_id: payment?.transactionId ?? valId.replace(/^VAL-/, ""),
      val_id: valId,
      amount: String(payment?.amount ?? 60),
      currency_type: "BDT",
      bank_tran_id: `BANK-${valId}`,
      card_type: "BKASH-BKash",
      tran_date: new Date().toISOString(),
    };
  },
  ...overrides,
});

describe("SSLCommerz Sandbox Payment Integration", () => {
  before(async () => {
    await mongoose.connect(env.DATABASE_URL);
    const [b1, b2] = await Branch.create([
      {
        branchCode: `T-ORIG-${Date.now().toString().slice(-6)}`,
        name: "Test Origin Branch",
        address: "10 Test Road",
        district: "Dhaka",
        area: "Mirpur",
        phone: "01711111111",
        isActive: true,
      },
      {
        branchCode: `T-DEST-${Date.now().toString().slice(-6)}`,
        name: "Test Dest Branch",
        address: "20 Test Road",
        district: "Dhaka",
        area: "Uttara",
        phone: "01722222222",
        isActive: true,
      },
    ]);
    originBranchId = String(b1._id);
    destBranchId = String(b2._id);
    createdBranchIds.push(originBranchId, destBranchId);

    operatorUser = {
      id: `op-${testSuffix}`,
      name: "Test Operator",
      email: `op-${testSuffix}@example.com`,
      role: "OPERATOR",
      status: "ACTIVE",
      branchId: originBranchId,
    };
  });

  after(async () => {
    setPaymentGatewayForTest(null);
    if (createdParcelIds.length > 0) {
      await Payment.deleteMany({ parcelId: { $in: createdParcelIds } });
      await TrackingHistory.deleteMany({ parcelId: { $in: createdParcelIds } });
      await Parcel.deleteMany({ _id: { $in: createdParcelIds } });
    }
    if (createdBranchIds.length > 0) {
      await Branch.deleteMany({ _id: { $in: createdBranchIds } });
    }
    await mongoose.disconnect();
  });

  it("enforces customer ownership on payment initiation", async () => {
    const parcel = await createTestParcel({ customerId: customerA.id, paymentMode: "PREPAID" });
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerB,
          { parcelId: String(parcel._id) },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 404
    );
  });

  it("rejects COD parcels from initiating online payment", async () => {
    const parcel = await createTestParcel({ paymentMode: "COD" });
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerA,
          { parcelId: String(parcel._id) },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 400 && /PREPAID/i.test(err.message)
    );
  });

  it("initiates PREPAID payment with server-calculated amount and handles gateway initiation failure", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });

    // 1. Gateway initiation failure marks Payment FAILED and keeps parcel unpaid
    const failingGateway = mockSuccessGateway({
      async initiateSession() {
        throw new Error("Gateway timeout");
      },
    });
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerA,
          { parcelId: String(parcel._id) },
          failingGateway
        ),
      (err: any) => err.statusCode === 502
    );
    const failedCount = await Payment.countDocuments({ parcelId: parcel._id, status: "FAILED" });
    assert.equal(failedCount, 1);

    // 2. Retry succeeds
    const init = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );
    assert.equal(init.amount, parcel.totalPayable);
    assert.equal(init.currency, "BDT");
    assert.ok(init.gatewayUrl.startsWith("https://sandbox.sslcommerz.com/"));

    const pDoc = await Parcel.findById(parcel._id).lean();
    assert.equal(pDoc?.paymentStatus, "PENDING");
  });

  it("lists only the customer's payments with tracking references and no gateway secrets", async () => {
    const parcel = await createTestParcel({
      customerId: customerA.id,
      paymentMode: "PREPAID",
    });
    const ownInit = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );

    const otherParcel = await createTestParcel({
      customerId: customerB.id,
      paymentMode: "PREPAID",
    });
    const otherInit = await PaymentService.initiatePrepaidPayment(
      customerB,
      { parcelId: String(otherParcel._id) },
      mockSuccessGateway()
    );

    const listed = await PaymentService.listMyPayments(customerA.id, {
      page: 1,
      limit: 100,
    });
    const own = listed.payments.find(
      (payment) => payment.transactionId === ownInit.transactionId
    );

    assert.ok(own, "own payment was not returned");
    assert.equal(own.id, ownInit.paymentId);
    assert.equal(String(own.parcelId), String(parcel._id));
    assert.equal(own.trackingId, parcel.trackingId);
    assert.equal(own.amount, parcel.totalPayable);
    assert.equal(own.currency, "BDT");
    assert.equal(own.paymentMethod, "SSLCOMMERZ");
    assert.equal(own.status, "PENDING");
    assert.equal(listed.pagination.page, 1);
    assert.equal(listed.pagination.limit, 100);

    assert.equal(
      listed.payments.some(
        (payment) => payment.transactionId === otherInit.transactionId
      ),
      false,
      "another customer's payment was returned"
    );

    const serialized = JSON.stringify(own);
    for (const secret of [
      "sessionKey",
      "valId",
      "gatewayResponse",
      "customerId",
    ]) {
      assert.equal(
        serialized.includes(secret),
        false,
        `sensitive field ${secret} was exposed`
      );
    }
  });

  it("blocks origin-branch receipt until payment is verified, and allows it after verification", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const init = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );

    // Blocked while PENDING
    await assert.rejects(
      () => ParcelService.receiveAtOrigin(operatorUser, String(parcel._id)),
      (err: any) => err.statusCode === 400 && /PAID/i.test(err.message)
    );

    // Verify payment
    const verified = await PaymentService.verifyAndCompletePayment(
      {
        tran_id: init.transactionId,
        val_id: `VAL-${init.transactionId}`,
        status: "VALID",
      },
      mockSuccessGateway()
    );
    assert.equal(verified.outcome, "PAID");

    // Origin receipt now succeeds
    const received = await ParcelService.receiveAtOrigin(operatorUser, String(parcel._id));
    assert.equal(received.parcelStatus, "RECEIVED_AT_ORIGIN");

    // Public tracking must NOT expose transactionId or valId
    const publicTrack = await ParcelService.getPublicTracking(parcel.trackingId);
    const serialized = JSON.stringify(publicTrack);
    assert.equal(serialized.includes(init.transactionId), false);
    assert.equal(serialized.includes("valId"), false);
  });

  it("rejects amount mismatch, currency mismatch, invalid transactionId, and unverified responses", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const init = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );

    // Invalid transactionId
    await assert.rejects(
      () =>
        PaymentService.verifyAndCompletePayment(
          { tran_id: "PP-TXN-DOES-NOT-EXIST", val_id: "VAL-1", status: "VALID" },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 404
    );

    // Amount mismatch
    const amountMismatch = await PaymentService.verifyAndCompletePayment(
      { tran_id: init.transactionId, val_id: `VAL-${init.transactionId}`, status: "VALID" },
      mockSuccessGateway({
        async validateTransaction(valId) {
          return {
            status: "VALID",
            tran_id: init.transactionId,
            val_id: valId,
            amount: "1",
            currency_type: "BDT",
          };
        },
      })
    );
    assert.equal(amountMismatch.outcome, "UNVERIFIED");

    // Currency mismatch
    const currencyMismatch = await PaymentService.verifyAndCompletePayment(
      { tran_id: init.transactionId, val_id: `VAL-${init.transactionId}`, status: "VALID" },
      mockSuccessGateway({
        async validateTransaction(valId) {
          return {
            status: "VALID",
            tran_id: init.transactionId,
            val_id: valId,
            amount: String(init.amount),
            currency_type: "USD",
          };
        },
      })
    );
    assert.equal(currencyMismatch.outcome, "UNVERIFIED");

    // Unverified gateway status
    const unverified = await PaymentService.verifyAndCompletePayment(
      { tran_id: init.transactionId, val_id: `VAL-${init.transactionId}`, status: "VALID" },
      mockSuccessGateway({
        async validateTransaction(valId) {
          return {
            status: "FAILED",
            tran_id: init.transactionId,
            val_id: valId,
            amount: String(init.amount),
            currency_type: "BDT",
          };
        },
      })
    );
    assert.equal(unverified.outcome, "UNVERIFIED");

    const pDoc = await Parcel.findById(parcel._id).lean();
    assert.notEqual(pDoc?.paymentStatus, "PAID");
  });

  it("handles failure and cancellation callbacks without marking parcel PAID", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const init1 = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );
    const failRes = await PaymentService.handleFailureOrCancelCallback("FAILED", {
      tran_id: init1.transactionId,
      error: "Insufficient funds",
    });
    assert.equal(failRes.outcome, "FAILED");

    const init2 = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );
    const cancelRes = await PaymentService.handleFailureOrCancelCallback("CANCELLED", {
      tran_id: init2.transactionId,
    });
    assert.equal(cancelRes.outcome, "CANCELLED");

    const pDoc = await Parcel.findById(parcel._id).lean();
    assert.notEqual(pDoc?.paymentStatus, "PAID");
  });

  it("is idempotent for duplicate callbacks, duplicate IPNs, and concurrent callbacks", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const init = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );
    const payload = {
      tran_id: init.transactionId,
      val_id: `VAL-${init.transactionId}`,
      status: "VALID",
    };

    // Concurrent success + IPN
    const [r1, r2, r3] = await Promise.all([
      PaymentService.verifyAndCompletePayment(payload, mockSuccessGateway()),
      PaymentService.verifyAndCompletePayment(payload, mockSuccessGateway()),
      PaymentService.verifyAndCompletePayment(payload, mockSuccessGateway()),
    ]);
    assert.equal(r1.outcome, "PAID");
    assert.equal(r2.outcome, "PAID");
    assert.equal(r3.outcome, "PAID");
    const freshCount = [r1, r2, r3].filter((r) => "alreadyProcessed" in r && !r.alreadyProcessed).length;
    assert.equal(freshCount, 1);

    const paidHistoryCount = await TrackingHistory.countDocuments({
      parcelId: parcel._id,
      status: "PAID",
    });
    assert.equal(paidHistoryCount, 1);
  });

  it("recovers interrupted state transitions where Payment is PAID but Parcel was not yet synced", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const init = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );

    // Simulate interruption right after Payment became PAID (parcelSyncedAt: null, Parcel still PENDING)
    await Payment.updateOne(
      { transactionId: init.transactionId },
      { $set: { status: "PAID", paidAt: new Date(), parcelSyncedAt: null, valId: `VAL-${init.transactionId}` } }
    );

    const lookup = await PaymentService.getMyPaymentByTransaction(customerA.id, init.transactionId);
    assert.equal(lookup.payment.status, "PAID");
    assert.equal(lookup.parcel?.paymentStatus, "PAID");

    const syncedPayment = await Payment.findOne({ transactionId: init.transactionId }).lean();
    assert.ok(syncedPayment?.parcelSyncedAt);
  });

  it("prevents late success callback from paying an already-paid parcel", async () => {
    const parcel = await createTestParcel({ paymentMode: "PREPAID" });
    const attempt1 = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );
    const attempt2 = await PaymentService.initiatePrepaidPayment(
      customerA,
      { parcelId: String(parcel._id) },
      mockSuccessGateway()
    );

    // Attempt 2 succeeds first
    const res2 = await PaymentService.verifyAndCompletePayment(
      { tran_id: attempt2.transactionId, val_id: `VAL-${attempt2.transactionId}`, status: "VALID" },
      mockSuccessGateway()
    );
    assert.equal(res2.outcome, "PAID");

    // Attempt 1 arrives late (note: attempt 1 was cancelled by syncParcelAfterVerifiedPayment, or if still pending, rejected)
    const res1 = await PaymentService.verifyAndCompletePayment(
      { tran_id: attempt1.transactionId, val_id: `VAL-${attempt1.transactionId}`, status: "VALID" },
      mockSuccessGateway()
    );
    assert.notEqual(res1.outcome, "PAID");

    // Initiating again on already-paid parcel is rejected
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerA,
          { parcelId: String(parcel._id) },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 400 && /already paid/i.test(err.message)
    );
  });

  it("rejects expired PREPAID bookings and cancelled parcels", async () => {
    const expiredParcel = await createTestParcel({
      paymentMode: "PREPAID",
      deadlineOffsetMs: -60_000,
    });
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerA,
          { parcelId: String(expiredParcel._id) },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 400 && /expired/i.test(err.message)
    );
    const expiredDoc = await Parcel.findById(expiredParcel._id).lean();
    assert.equal(expiredDoc?.paymentStatus, "EXPIRED");

    const cancelledParcel = await createTestParcel({ paymentMode: "PREPAID" });
    await ParcelService.cancelMyParcel(customerA.id, String(cancelledParcel._id));
    await assert.rejects(
      () =>
        PaymentService.initiatePrepaidPayment(
          customerA,
          { parcelId: String(cancelledParcel._id) },
          mockSuccessGateway()
        ),
      (err: any) => err.statusCode === 400 && /Cancelled/i.test(err.message)
    );
  });
});
