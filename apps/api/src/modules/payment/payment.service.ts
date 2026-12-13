import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import env from "../../config/env.js";
import { Parcel } from "../parcel/parcel.model.js";
import { TrackingHistory } from "../parcel/tracking-history.model.js";
import type { AuthUser } from "../user/user.types.js";
import type { IPayment, SanitizedGatewayResponse } from "./payment.interface.js";
import { Payment } from "./payment.model.js";
import {
  defaultSslCommerzGateway,
  type SslCommerzGateway,
  type SslCommerzValidationResponse,
} from "./sslcommerz.client.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const err = new Error(message) as HttpError;
  err.statusCode = statusCode;
  return err;
};

const asStr = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

const parsePositiveInt = (value: unknown, fallback: number, field: string): number => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return parsed;
};

const isDeadlinePassed = (deadline?: Date | string | null): boolean => {
  if (!deadline) return false;
  const d = new Date(deadline);
  return Number.isFinite(d.getTime()) && d.getTime() < Date.now();
};

const sanitizeValidationResponse = (
  v: SslCommerzValidationResponse
): SanitizedGatewayResponse => ({
  status: v.status,
  tranId: v.tran_id,
  valId: v.val_id,
  bankTranId: v.bank_tran_id,
  amount: v.amount !== undefined ? String(v.amount) : undefined,
  currencyType: v.currency_type ?? v.currency,
  cardType: v.card_type,
  cardIssuer: v.card_issuer,
  tranDate: v.tran_date,
  validatedOn: v.validated_on,
});

const generateTransactionId = (): string => {
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `PP-TXN-${Date.now()}-${rand}`;
};

let activeGateway: SslCommerzGateway = defaultSslCommerzGateway;

export const setPaymentGatewayForTest = (gateway: SslCommerzGateway | null): void => {
  activeGateway = gateway ?? defaultSslCommerzGateway;
};

/**
 * Completes Parcel + TrackingHistory updates for an already-verified PAID payment
 * whose parcelSyncedAt is still null (standalone-MongoDB-safe recovery).
 */
async function syncParcelAfterVerifiedPayment(payment: IPayment & { _id: unknown }) {
  const parcel = await Parcel.findById(payment.parcelId);
  if (!parcel) return;

  if (
    parcel.paymentMode === "PREPAID" &&
    parcel.parcelStatus === "BOOKED" &&
    parcel.paymentStatus !== "PAID"
  ) {
    await Parcel.findOneAndUpdate(
      {
        _id: parcel._id,
        parcelStatus: "BOOKED",
        paymentMode: "PREPAID",
        paymentStatus: { $ne: "PAID" },
      },
      {
        $set: {
          paymentStatus: "PAID",
          paidAt: payment.paidAt ?? new Date(),
          paidTransactionId: payment.transactionId,
        },
      },
      { new: true }
    );
  }

  const latestParcel = await Parcel.findById(payment.parcelId).lean();
  if (
    latestParcel &&
    latestParcel.paymentStatus === "PAID" &&
    (!latestParcel.paidTransactionId ||
      latestParcel.paidTransactionId === payment.transactionId)
  ) {
    // Atomic lock: only one worker can claim parcelSyncedAt for this payment
    const claimedSync = await Payment.findOneAndUpdate(
      { _id: payment._id, parcelSyncedAt: null },
      { $set: { parcelSyncedAt: new Date() } }
    );

    if (claimedSync) {
      const historyExists = await TrackingHistory.exists({
        parcelId: latestParcel._id,
        status: "PAID",
      });
      if (!historyExists) {
        await TrackingHistory.create({
          parcelId: latestParcel._id,
          trackingId: latestParcel.trackingId,
          status: "PAID",
          note: "Prepaid delivery charge paid and verified via SSLCommerz.",
          location: "Online Payment (SSLCommerz)",
          branchId: (latestParcel.originBranchId as any) ?? null,
          actorUserId: payment.customerId,
          actorRole: "SYSTEM",
          isPublic: false,
        });
      }

      // Supersede any other open attempts for this parcel
      await Payment.updateMany(
        {
          parcelId: latestParcel._id,
          _id: { $ne: payment._id },
          status: { $in: ["INITIATED", "PENDING"] },
        },
        {
          $set: {
            status: "CANCELLED",
            failureReason: "Superseded by another completed payment",
          },
        }
      );
    }
  }
}

export async function recoverUnsyncedPaidPaymentForParcel(parcelId: string): Promise<void> {
  const unsynced = await Payment.findOne({
    parcelId,
    status: "PAID",
    parcelSyncedAt: null,
  });
  if (unsynced) {
    await syncParcelAfterVerifiedPayment(unsynced);
  }
}

async function expirePrepaidBookingAndPayments(parcelId: string): Promise<void> {
  await Promise.all([
    Parcel.updateOne(
      {
        _id: parcelId,
        parcelStatus: "BOOKED",
        paymentMode: "PREPAID",
        paymentStatus: { $ne: "PAID" },
      },
      { $set: { paymentStatus: "EXPIRED" } }
    ),
    Payment.updateMany(
      { parcelId, status: { $in: ["INITIATED", "PENDING"] } },
      {
        $set: {
          status: "EXPIRED",
          failureReason: "24-hour prepaid payment window expired",
        },
      }
    ),
  ]);
}

export const PaymentService = {
  async initiatePrepaidPayment(
    user: AuthUser,
    payload: unknown,
    gateway: SslCommerzGateway = activeGateway
  ) {
    if (!payload || typeof payload !== "object") {
      throw httpError(400, "Request body is required");
    }
    const parcelId = asStr((payload as Record<string, unknown>).parcelId);
    if (!ObjectId.isValid(parcelId)) {
      throw httpError(400, "Invalid parcelId");
    }

    await recoverUnsyncedPaidPaymentForParcel(parcelId);

    const parcel = await Parcel.findOne({ _id: parcelId, customerId: user.id });
    if (!parcel) {
      throw httpError(404, "Parcel not found");
    }
    if (parcel.paymentMode !== "PREPAID") {
      throw httpError(400, "Only PREPAID parcels can initiate online payment");
    }
    if (parcel.parcelStatus === "CANCELLED") {
      throw httpError(400, "Cancelled parcels cannot be paid");
    }
    if (parcel.parcelStatus !== "BOOKED") {
      throw httpError(400, "Only BOOKED parcels can initiate payment");
    }
    if (parcel.paymentStatus === "PAID") {
      throw httpError(400, "Parcel is already paid");
    }
    if (parcel.paymentStatus === "EXPIRED" || isDeadlinePassed(parcel.paymentDeadlineAt)) {
      await expirePrepaidBookingAndPayments(parcelId);
      throw httpError(400, "Prepaid payment window (24 hours) has expired");
    }

    const amount = parcel.totalPayable;
    if (!Number.isInteger(amount) || amount <= 0) {
      throw httpError(400, "Invalid parcel payable amount");
    }

    const transactionId = generateTransactionId();
    const payment = await Payment.create({
      parcelId: parcel._id,
      customerId: user.id,
      transactionId,
      amount,
      currency: "BDT",
      paymentMethod: "SSLCOMMERZ",
      gatewayName: "SSLCOMMERZ",
      status: "INITIATED",
      purpose: "PREPAID_DELIVERY_CHARGE",
      expiresAt: parcel.paymentDeadlineAt ?? null,
    });

    const apiBase = env.APP_URL.replace(/\/+$/, "");

    try {
      const session = await gateway.initiateSession({
        transactionId,
        amount,
        currency: "BDT",
        successUrl: `${apiBase}/api/v1/payments/sslcommerz/success`,
        failUrl: `${apiBase}/api/v1/payments/sslcommerz/fail`,
        cancelUrl: `${apiBase}/api/v1/payments/sslcommerz/cancel`,
        ipnUrl: `${apiBase}/api/v1/payments/sslcommerz/ipn`,
        customerName: user.name || parcel.sender.name,
        customerEmail: user.email,
        customerAddress: parcel.sender.address,
        customerCity: parcel.sender.district,
        customerPhone: parcel.sender.phone,
        productName: `ParcelPro Delivery (${parcel.trackingId})`,
        productCategory: parcel.category,
        parcelId: String(parcel._id),
        trackingId: parcel.trackingId,
      });

      await Payment.updateOne(
        { _id: payment._id, status: "INITIATED" },
        {
          $set: {
            status: "PENDING",
            sessionKey: session.sessionKey,
            gatewayResponse: { status: "SUCCESS", sessionKey: session.sessionKey ?? undefined },
          },
        }
      );

      await Parcel.updateOne(
        { _id: parcel._id, parcelStatus: "BOOKED", paymentStatus: "UNPAID" },
        { $set: { paymentStatus: "PENDING" } }
      );

      return {
        paymentId: String(payment._id),
        transactionId,
        gatewayUrl: session.gatewayUrl,
        amount,
        currency: "BDT",
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SSLCommerz initiation failed";
      await Payment.updateOne(
        { _id: payment._id, status: "INITIATED" },
        {
          $set: {
            status: "FAILED",
            failureReason: msg,
            gatewayResponse: { status: "FAILED", error: msg },
          },
        }
      );
      throw httpError(502, "Could not initiate payment session with SSLCommerz");
    }
  },

  async verifyAndCompletePayment(
    payload: unknown,
    gateway: SslCommerzGateway = activeGateway
  ) {
    const body = (payload && typeof payload === "object" ? payload : {}) as Record<
      string,
      unknown
    >;
    const tranId = asStr(body.tran_id);
    const valId = asStr(body.val_id);
    const cbStatus = asStr(body.status).toUpperCase();
    const cbStoreId = asStr(body.store_id);

    if (!tranId) {
      throw httpError(400, "Missing transaction ID");
    }

    if (cbStoreId && env.SSLCOMMERZ_STORE_ID && cbStoreId !== env.SSLCOMMERZ_STORE_ID) {
      return { outcome: "UNVERIFIED" as const, reason: "Merchant store_id mismatch", tranId };
    }

    const payment = await Payment.findOne({ transactionId: tranId });
    if (!payment) {
      throw httpError(404, "Payment transaction not found");
    }

    if (payment.status === "PAID") {
      await syncParcelAfterVerifiedPayment(payment);
      return {
        outcome: "PAID" as const,
        alreadyProcessed: true,
        tranId,
        parcelId: String(payment.parcelId),
        paymentId: String(payment._id),
        transactionId: payment.transactionId,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
      };
    }

    if (
      payment.status === "FAILED" ||
      payment.status === "CANCELLED" ||
      payment.status === "EXPIRED"
    ) {
      return {
        outcome: payment.status,
        alreadyProcessed: true,
        tranId,
        parcelId: String(payment.parcelId),
        paymentId: String(payment._id),
        transactionId: payment.transactionId,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
      };
    }

    const parcel = await Parcel.findById(payment.parcelId);
    if (!parcel) {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: ["INITIATED", "PENDING"] } },
        { $set: { status: "FAILED", failureReason: "Associated parcel not found" } }
      );
      return { outcome: "REJECTED" as const, reason: "Parcel not found", tranId };
    }

    if (parcel.paymentMode !== "PREPAID" || parcel.parcelStatus !== "BOOKED") {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: ["INITIATED", "PENDING"] } },
        { $set: { status: "FAILED", failureReason: "Parcel is no longer payable" } }
      );
      return { outcome: "REJECTED" as const, reason: "Parcel is no longer payable", tranId };
    }

    if (
      parcel.paymentStatus === "PAID" &&
      parcel.paidTransactionId &&
      parcel.paidTransactionId !== payment.transactionId
    ) {
      await Payment.updateOne(
        { _id: payment._id, status: { $in: ["INITIATED", "PENDING"] } },
        {
          $set: {
            status: "FAILED",
            failureReason: "Parcel already paid by another transaction",
          },
        }
      );
      return {
        outcome: "REJECTED" as const,
        reason: "Parcel already paid by another transaction",
        tranId,
      };
    }

    if (parcel.paymentStatus === "EXPIRED" || isDeadlinePassed(parcel.paymentDeadlineAt)) {
      await expirePrepaidBookingAndPayments(String(parcel._id));
      return { outcome: "EXPIRED" as const, reason: "Payment deadline expired", tranId };
    }

    if (!valId || (cbStatus && cbStatus !== "VALID" && cbStatus !== "VALIDATED")) {
      return {
        outcome: "UNVERIFIED" as const,
        reason: "Missing or non-valid gateway status/val_id",
        tranId,
      };
    }

    let validation: SslCommerzValidationResponse;
    try {
      validation = await gateway.validateTransaction(valId);
    } catch {
      return {
        outcome: "UNVERIFIED" as const,
        reason: "Gateway validation API request failed",
        tranId,
      };
    }

    const vStatus = asStr(validation.status).toUpperCase();
    const vTranId = asStr(validation.tran_id);
    const vCurrency = asStr(validation.currency_type ?? validation.currency).toUpperCase();
    const vAmount = Number(validation.amount);
    const vStoreId = asStr(validation.store_id);

    const isValidStatus = vStatus === "VALID" || vStatus === "VALIDATED";
    const isTranMatch = vTranId === payment.transactionId;
    const isAmountMatch =
      Number.isFinite(vAmount) &&
      Math.round(vAmount * 100) === Math.round(payment.amount * 100);
    const isCurrencyMatch = vCurrency === payment.currency.toUpperCase();
    const isStoreMatch =
      !vStoreId || !env.SSLCOMMERZ_STORE_ID || vStoreId === env.SSLCOMMERZ_STORE_ID;

    if (
      !isValidStatus ||
      !isTranMatch ||
      !isAmountMatch ||
      !isCurrencyMatch ||
      !isStoreMatch
    ) {
      return {
        outcome: "UNVERIFIED" as const,
        reason: "Gateway validation mismatch",
        tranId,
      };
    }

    const paidAt = new Date();
    const locked = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["INITIATED", "PENDING"] } },
      {
        $set: {
          status: "PAID",
          valId,
          gatewayTransactionId: asStr(validation.bank_tran_id) || null,
          gatewayResponse: sanitizeValidationResponse(validation),
          paidAt,
          parcelSyncedAt: null,
        },
      },
      { new: true }
    );

    if (!locked) {
      const reloaded = await Payment.findById(payment._id);
      if (reloaded && reloaded.status === "PAID") {
        await syncParcelAfterVerifiedPayment(reloaded);
        return {
          outcome: "PAID" as const,
          alreadyProcessed: true,
          tranId,
          parcelId: String(payment.parcelId),
          paymentId: String(reloaded._id),
          transactionId: reloaded.transactionId,
          amount: reloaded.amount,
          currency: reloaded.currency,
          paymentMethod: reloaded.paymentMethod,
        };
      }
      return {
        outcome: "UNVERIFIED" as const,
        reason: "Payment state changed concurrently",
        tranId,
      };
    }

    await syncParcelAfterVerifiedPayment(locked);

    return {
      outcome: "PAID" as const,
      alreadyProcessed: false,
      tranId,
      parcelId: String(payment.parcelId),
      paymentId: String(locked._id),
      transactionId: locked.transactionId,
      amount: locked.amount,
      currency: locked.currency,
      paymentMethod: locked.paymentMethod,
      trackingId: parcel.trackingId,
    };
  },

  async handleFailureOrCancelCallback(
    targetStatus: "FAILED" | "CANCELLED",
    payload: unknown
  ) {
    const body = (payload && typeof payload === "object" ? payload : {}) as Record<
      string,
      unknown
    >;
    const tranId = asStr(body.tran_id);
    if (!tranId) {
      return { outcome: targetStatus, found: false, tranId: "" };
    }

    const payment = await Payment.findOne({ transactionId: tranId });
    if (!payment) {
      return { outcome: targetStatus, found: false, tranId };
    }

    if (payment.status === "PAID") {
      await syncParcelAfterVerifiedPayment(payment);
      return {
        outcome: "PAID" as const,
        found: true,
        tranId,
        paymentId: String(payment._id),
        transactionId: payment.transactionId,
        parcelId: String(payment.parcelId),
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
      };
    }

    const reason =
      asStr(body.error) ||
      (targetStatus === "CANCELLED"
        ? "Customer cancelled payment at gateway"
        : "Payment failed at gateway");

    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["INITIATED", "PENDING"] } },
      {
        $set: {
          status: targetStatus,
          failureReason: reason,
          gatewayResponse: { status: targetStatus, error: reason },
        },
      },
      { new: true }
    );

    const finalStatus = updated?.status ?? payment.status;

    return {
      outcome: finalStatus,
      found: true,
      changed: Boolean(updated),
      tranId,
      paymentId: String(payment._id),
      transactionId: payment.transactionId,
      parcelId: String(payment.parcelId),
      amount: payment.amount,
      currency: payment.currency,
      paymentMethod: payment.paymentMethod,
      reason,
    };
  },

  async listMyPayments(
    customerId: string,
    query: { page?: unknown; limit?: unknown; parcelId?: unknown } = {}
  ) {
    const filter: Record<string, unknown> = { customerId };
    if (typeof query.parcelId === "string" && query.parcelId.trim()) {
      if (!ObjectId.isValid(query.parcelId.trim())) {
        throw httpError(400, "Invalid parcelId");
      }
      filter.parcelId = query.parcelId.trim();
    }

    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, payments] = await Promise.all([
      Payment.countDocuments(filter),
      Payment.find(filter)
        .select(
          "parcelId transactionId amount currency paymentMethod gatewayName status purpose paidAt expiresAt createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    // The customer history page needs the tracking reference. Resolve it for
    // the current page only and keep the ownership check on the parcel query.
    const parcelIds = payments.map((payment) => String(payment.parcelId));
    const parcels =
      parcelIds.length > 0
        ? await Parcel.find({ _id: { $in: parcelIds }, customerId })
            .select("trackingId")
            .lean()
        : [];
    const trackingByParcel = new Map(
      parcels.map((parcel) => [String(parcel._id), parcel.trackingId])
    );

    return {
      payments: payments.map((payment) => ({
        ...payment,
        id: String(payment._id),
        trackingId: trackingByParcel.get(String(payment.parcelId)) ?? null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getMyPaymentByTransaction(customerId: string, transactionId: string) {
    const tranId = asStr(transactionId);
    if (!tranId) throw httpError(400, "transactionId is required");

    const payment = await Payment.findOne({ transactionId: tranId, customerId });
    if (!payment) throw httpError(404, "Payment not found");

    if (payment.status === "PAID" && !payment.parcelSyncedAt) {
      await syncParcelAfterVerifiedPayment(payment);
    }

    const parcel = await Parcel.findOne({
      _id: payment.parcelId,
      customerId,
    })
      .select("trackingId parcelStatus paymentMode paymentStatus totalPayable paidAt")
      .lean();

    return {
      payment: {
        id: String(payment._id),
        parcelId: String(payment.parcelId),
        transactionId: payment.transactionId,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        gatewayName: payment.gatewayName,
        status: payment.status,
        paidAt: payment.paidAt ?? null,
        expiresAt: payment.expiresAt ?? null,
        createdAt: payment.createdAt,
      },
      parcel,
    };
  },
};
