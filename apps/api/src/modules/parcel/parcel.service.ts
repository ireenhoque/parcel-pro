import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import mongoose from "mongoose";
import { Branch } from "../branch/branch.model.js";
import { Payment } from "../payment/payment.model.js";
import { recoverUnsyncedPaidPaymentForParcel } from "../payment/payment.service.js";
import { PricingService } from "../pricing/pricing.service.js";
import { Parcel } from "./parcel.model.js";
import { TrackingHistory } from "./tracking-history.model.js";
import { toPublicTrackingTimeline } from "./public-tracking.js";
import type { IParcel, ContactInfo, ParcelCategory, PaymentMode } from "./parcel.interface.js";
import type { AuthUser } from "../user/user.types.js";

type HttpError = Error & { statusCode: number };
const httpError = (statusCode: number, message: string): HttpError => {
  const e = new Error(message) as HttpError;
  e.statusCode = statusCode;
  return e;
};

const requireText = (v: unknown, field: string): string => {
  if (typeof v !== "string" || !v.trim()) throw httpError(400, `${field} is required`);
  return v.trim();
};

const parseContact = (v: unknown, label: string): ContactInfo => {
  if (!v || typeof v !== "object") throw httpError(400, `${label} is required`);
  const o = v as Record<string, unknown>;
  return {
    name: requireText(o.name, `${label}.name`),
    phone: requireText(o.phone, `${label}.phone`),
    address: requireText(o.address, `${label}.address`),
    district: requireText(o.district, `${label}.district`),
    area: requireText(o.area, `${label}.area`),
  };
};

const CATEGORIES: ParcelCategory[] = ["DOCUMENT", "PARCEL", "ELECTRONICS", "FRAGILE", "OTHER"];
const PAYMENT_MODES: PaymentMode[] = ["PREPAID", "COD"];

const parseWeight = (v: unknown, maxWeightKg: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n <= 0) throw httpError(400, "weightKg must be greater than 0");
  if (n > maxWeightKg) throw httpError(400, `weightKg must not exceed ${maxWeightKg} kg`);
  return Math.round(n * 100) / 100;
};

const parseDeclaredValue = (v: unknown): number => {
  if (v === undefined || v === null || v === "") return 0;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw httpError(400, "declaredValue must be a non-negative integer (BDT)");
  }
  return n;
};

const parseCodAmount = (v: unknown): number => {
  if (v === undefined || v === null || v === "") return 0;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw httpError(400, "codCollectionAmount must be a non-negative integer (BDT)");
  }
  return n;
};

const ensureObjectId = (id: unknown, field: string): string => {
  if (typeof id !== "string" || !ObjectId.isValid(id)) throw httpError(400, `${field} is invalid`);
  return id;
};

const generateTrackingId = (): string => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PP-${date}-${rand}`;
};

async function createUniqueTrackingId(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const trackingId = generateTrackingId();
    const exists = await Parcel.exists({ trackingId });
    if (!exists) return trackingId;
  }
  throw httpError(500, "Could not generate a unique tracking ID");
}

const parseBookingPayload = (payload: unknown, maxWeightKg: number) => {
  if (!payload || typeof payload !== "object") throw httpError(400, "Request body is required");
  const b = payload as Record<string, unknown>;

  const category = b.category;
  if (!CATEGORIES.includes(category as ParcelCategory)) {
    throw httpError(400, "category is invalid");
  }
  const paymentMode = b.paymentMode;
  if (!PAYMENT_MODES.includes(paymentMode as PaymentMode)) {
    throw httpError(400, "paymentMode must be PREPAID or COD");
  }

  return {
    sender: parseContact(b.sender, "sender"),
    receiver: parseContact(b.receiver, "receiver"),
    originBranchId: ensureObjectId(b.originBranchId, "originBranchId"),
    destinationBranchId: ensureObjectId(b.destinationBranchId, "destinationBranchId"),
    category: category as ParcelCategory,
    description: typeof b.description === "string" ? b.description.trim() : "",
    weightKg: parseWeight(b.weightKg, maxWeightKg),
    declaredValue: parseDeclaredValue(b.declaredValue),
    deliveryInstructions: typeof b.deliveryInstructions === "string" ? b.deliveryInstructions.trim() : "",
    paymentMode: paymentMode as PaymentMode,
    codCollectionAmount: parseCodAmount(b.codCollectionAmount),
  };
};

const idStr = (v: unknown): string => {
  if (!v) return "";
  if (typeof v === "string") return v;
  if (typeof v === "object" && v !== null && "_id" in (v as Record<string, unknown>)) {
    return String((v as { _id: unknown })._id);
  }
  return String(v);
};

const ensureOperatorBranch = (user: AuthUser): string => {
  if (user.role !== "OPERATOR") throw httpError(403, "Operator role required");
  if (!user.branchId || !ObjectId.isValid(user.branchId)) {
    throw httpError(403, "Operator is not assigned to a valid branch");
  }
  return user.branchId;
};

const branchLocation = (branch: { name: string; area: string; district: string }) =>
  `${branch.name} (${branch.area}, ${branch.district})`;

const usersCollection = () => mongoose.connection.getClient().db().collection("user");

const ADMIN_CANCELLABLE_STATUSES = [
  "DELIVERY_FAILED",
  "RECEIVED_AT_DESTINATION",
  "RECEIVED_AT_ORIGIN",
  "DISPATCHED",
] as const;

/**
 * Shared eligibility rules for the admin failed-parcel resolution actions.
 * Both the resolution endpoint and the admin detail view use this helper so
 * the UI can never offer an action the backend would reject.
 */
export const getAdminResolutionActions = (parcelStatus: string) => ({
  canCancel: (ADMIN_CANCELLABLE_STATUSES as readonly string[]).includes(parcelStatus),
  canReturnToBranch: parcelStatus === "DELIVERY_FAILED",
});

const parsePositiveInt = (value: unknown, fallback: number, field: string): number => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return parsed;
};

const asPositiveInt = (v: unknown, field: string): number => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) throw httpError(400, `${field} must be a non-negative integer`);
  return n;
};

const isPrepaidExpired = (parcel: { paymentMode?: string; paymentStatus?: string; paymentDeadlineAt?: Date | string | null }) => {
  if (parcel.paymentMode !== "PREPAID") return false;
  if (parcel.paymentStatus === "PAID") return false;
  if (!parcel.paymentDeadlineAt) return false;
  const deadline = new Date(parcel.paymentDeadlineAt);
  return Number.isFinite(deadline.getTime()) && deadline.getTime() < Date.now();
};

async function markPrepaidExpiredIfNeeded(parcel: any) {
  if (!isPrepaidExpired(parcel)) return parcel;
  if (parcel.parcelStatus !== "BOOKED") return parcel;
  const updated = await Parcel.findOneAndUpdate(
    { _id: parcel._id, parcelStatus: "BOOKED", paymentMode: "PREPAID", paymentStatus: { $ne: "PAID" } },
    { $set: { paymentStatus: "EXPIRED" } },
    { new: true }
  );
  const current = updated ?? (await Parcel.findById(parcel._id));
  if (current) {
    const existing = await TrackingHistory.exists({ parcelId: current._id, status: "EXPIRED" });
    if (!existing) {
      try {
        await TrackingHistory.create({
          parcelId: current._id,
          trackingId: current.trackingId,
          status: "EXPIRED",
          note: "Prepaid payment window expired (24 hours). Parcel was not processed.",
          location: "System",
          branchId: (current.originBranchId as any) ?? null,
          actorUserId: null,
          actorRole: "SYSTEM",
          isPublic: true,
        });
      } catch {
        // Best-effort history; expiry state is already persisted.
      }
    }
  }
  return current ?? parcel;
}

async function appendHistoryOrRollback(args: {
  updated: any;
  previousStatus: string;
  previousFields?: Record<string, unknown>;
  history: Record<string, unknown>;
}) {
  try {
    await TrackingHistory.create(args.history);
  } catch (err) {
    // Standalone-Mongo-safe compensation: attempt to restore previous state.
    try {
      await Parcel.updateOne({ _id: args.updated._id, parcelStatus: args.updated.parcelStatus }, { $set: { parcelStatus: args.previousStatus, ...(args.previousFields ?? {}) } });
    } catch {
      // rollback failed; surface explicit error
    }
    const e = httpError(500, "Parcel status was updated but tracking history could not be recorded. Please retry; if the issue persists, contact support.");
    (e as any).cause = err;
    throw e;
  }
}

export const ParcelService = {
  async quotePrice(payload: unknown) {
    const config = await PricingService.getActiveConfig();
    if (!payload || typeof payload !== "object") throw httpError(400, "Request body is required");
    const b = payload as Record<string, unknown>;
    const originBranchId = ensureObjectId(b.originBranchId, "originBranchId");
    const destinationBranchId = ensureObjectId(b.destinationBranchId, "destinationBranchId");
    const weightKg = parseWeight(b.weightKg, config.maxWeightKg);

    const [origin, destination] = await Promise.all([
      Branch.findOne({ _id: originBranchId, isActive: true }),
      Branch.findOne({ _id: destinationBranchId, isActive: true }),
    ]);
    if (!origin) throw httpError(400, "Origin branch is invalid or inactive");
    if (!destination) throw httpError(400, "Destination branch is invalid or inactive");

    const deliveryCharge = PricingService.calculateDeliveryCharge({
      originDistrict: origin.district,
      destinationDistrict: destination.district,
      weightKg,
      config,
    });

    return {
      deliveryCharge,
      currency: config.currency,
      maxWeightKg: config.maxWeightKg,
      pricingRule: {
        sameCityDistrict: "Dhaka",
        baseWeightKg: config.baseWeightKg,
        dhakaSameCityBaseCharge: config.dhakaSameCityBaseCharge,
        outsideDhakaBaseCharge: config.outsideDhakaBaseCharge,
        extraPerKgOrPartial: config.extraPerKgOrPartial,
      },
    };
  },

  async createBooking(customerId: string, payload: unknown) {
    const config = await PricingService.getActiveConfig();
    const data = parseBookingPayload(payload, config.maxWeightKg);

    const [origin, destination] = await Promise.all([
      Branch.findOne({ _id: data.originBranchId, isActive: true }),
      Branch.findOne({ _id: data.destinationBranchId, isActive: true }),
    ]);
    if (!origin) throw httpError(400, "Origin branch is invalid or inactive");
    if (!destination) throw httpError(400, "Destination branch is invalid or inactive");

    const deliveryCharge = PricingService.calculateDeliveryCharge({
      originDistrict: origin.district,
      destinationDistrict: destination.district,
      weightKg: data.weightKg,
      config,
    });

    const codCollectionAmount = data.paymentMode === "COD" ? data.codCollectionAmount : 0;
    const totalPayable = deliveryCharge + codCollectionAmount;
    const trackingId = await createUniqueTrackingId();
    const now = new Date();
    const paymentDeadlineAt =
      data.paymentMode === "PREPAID" ? new Date(now.getTime() + 24 * 60 * 60 * 1000) : null;

    const parcel = await Parcel.create({
      trackingId,
      customerId,
      sender: data.sender,
      receiver: data.receiver,
      originBranchId: new mongoose.Types.ObjectId(data.originBranchId),
      destinationBranchId: new mongoose.Types.ObjectId(data.destinationBranchId),
      currentBranchId: new mongoose.Types.ObjectId(data.originBranchId),
      category: data.category,
      description: data.description,
      weightKg: data.weightKg,
      declaredValue: data.declaredValue,
      deliveryInstructions: data.deliveryInstructions,
      paymentMode: data.paymentMode,
      parcelStatus: "BOOKED",
      deliveryCharge,
      codCollectionAmount,
      totalPayable,
      paymentStatus: data.paymentMode === "PREPAID" ? "UNPAID" : "COD_PENDING",
      deliveryAttemptCount: 0,
      paymentDeadlineAt,
    });

    await TrackingHistory.create({
      parcelId: parcel._id,
      trackingId,
      status: "BOOKED",
      note: "Parcel booking created. Customer should submit the parcel to the origin branch.",
      location: branchLocation(origin),
      branchId: origin._id,
      actorUserId: customerId,
      actorRole: "CUSTOMER",
      isPublic: true,
    });

    return parcel;
  },

  async listMyParcels(customerId: string, query: { page?: unknown; limit?: unknown } = {}) {
    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, parcels] = await Promise.all([
      Parcel.countDocuments({ customerId }),
      Parcel.find({ customerId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return {
      parcels,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getMyParcel(customerId: string, parcelId: string) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    await recoverUnsyncedPaidPaymentForParcel(parcelId);
    const parcel = await Parcel.findOne({ _id: parcelId, customerId }).lean();
    if (!parcel) throw httpError(404, "Parcel not found");
    return parcel;
  },

  async updateMyParcel(customerId: string, parcelId: string, payload: unknown) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findOne({ _id: parcelId, customerId });
    if (!parcel) throw httpError(404, "Parcel not found");
    if (parcel.parcelStatus !== "BOOKED") {
      throw httpError(400, "Parcel can only be edited before origin branch receives it");
    }

    const config = await PricingService.getActiveConfig();
    const data = parseBookingPayload(payload, config.maxWeightKg);

    const [origin, destination] = await Promise.all([
      Branch.findOne({ _id: data.originBranchId, isActive: true }),
      Branch.findOne({ _id: data.destinationBranchId, isActive: true }),
    ]);
    if (!origin) throw httpError(400, "Origin branch is invalid or inactive");
    if (!destination) throw httpError(400, "Destination branch is invalid or inactive");

    const deliveryCharge = PricingService.calculateDeliveryCharge({
      originDistrict: origin.district,
      destinationDistrict: destination.district,
      weightKg: data.weightKg,
      config,
    });
    const codCollectionAmount = data.paymentMode === "COD" ? data.codCollectionAmount : 0;

    parcel.sender = data.sender;
    parcel.receiver = data.receiver;
    parcel.originBranchId = new mongoose.Types.ObjectId(data.originBranchId) as any;
    parcel.destinationBranchId = new mongoose.Types.ObjectId(data.destinationBranchId) as any;
    parcel.currentBranchId = new mongoose.Types.ObjectId(data.originBranchId) as any;
    parcel.category = data.category;
    parcel.description = data.description;
    parcel.weightKg = data.weightKg;
    parcel.declaredValue = data.declaredValue;
    parcel.deliveryInstructions = data.deliveryInstructions;
    parcel.paymentMode = data.paymentMode;
    parcel.deliveryCharge = deliveryCharge;
    parcel.codCollectionAmount = codCollectionAmount;
    parcel.totalPayable = deliveryCharge + codCollectionAmount;
    parcel.paymentStatus = data.paymentMode === "PREPAID" ? "UNPAID" : "COD_PENDING";
    parcel.paymentDeadlineAt =
      data.paymentMode === "PREPAID" ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;

    await parcel.save();
    return parcel.toObject();
  },

  async cancelMyParcel(customerId: string, parcelId: string) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findOne({ _id: parcelId, customerId });
    if (!parcel) throw httpError(404, "Parcel not found");
    if (parcel.parcelStatus !== "BOOKED") {
      throw httpError(400, "Parcel can only be cancelled before origin branch receives it");
    }

    parcel.parcelStatus = "CANCELLED";
    parcel.cancelledAt = new Date();
    parcel.cancelledBy = customerId;
    parcel.cancelReason = "Cancelled by customer before origin branch receipt";
    await parcel.save();

    await TrackingHistory.create({
      parcelId: parcel._id,
      trackingId: parcel.trackingId,
      status: "CANCELLED",
      note: "Parcel cancelled by customer before origin branch receipt.",
      location: "Online",
      branchId: parcel.originBranchId as any,
      actorUserId: customerId,
      actorRole: "CUSTOMER",
      isPublic: true,
    });

    return parcel.toObject();
  },

  // --- Operator/Admin processing ---

  async listOperatorParcels(user: AuthUser, query: { status?: unknown; search?: unknown; page?: unknown; limit?: unknown }) {
    const branchId = ensureOperatorBranch(user);
    const filter: Record<string, unknown> = {
      $or: [{ originBranchId: branchId }, { destinationBranchId: branchId }, { currentBranchId: branchId }],
    };
    if (typeof query.status === "string" && query.status.trim()) {
      filter.parcelStatus = query.status.trim();
    }
    if (typeof query.search === "string" && query.search.trim()) {
      filter.trackingId = { $regex: query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    }
    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, parcels] = await Promise.all([
      Parcel.countDocuments(filter),
      Parcel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return {
      parcels,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getOperatorParcel(user: AuthUser, parcelId: string) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findOne({
      _id: parcelId,
      $or: [{ originBranchId: branchId }, { destinationBranchId: branchId }, { currentBranchId: branchId }],
    }).lean();
    if (!parcel) throw httpError(404, "Parcel not found or not accessible for your branch");
    const history = await TrackingHistory.find({ parcelId: parcel._id }).sort({ createdAt: 1 }).lean();
    return { parcel, history };
  },

  async receiveAtOrigin(user: AuthUser, parcelId: string) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    await recoverUnsyncedPaidPaymentForParcel(parcelId);
    const found = await Parcel.findById(parcelId);
    if (!found) throw httpError(404, "Parcel not found");
    let parcel = found;
    if (idStr(parcel.originBranchId) !== branchId) throw httpError(403, "Only the origin branch operator can receive this parcel");
    if (parcel.parcelStatus !== "BOOKED") throw httpError(400, "Parcel is not in a receivable BOOKED state");
    if (parcel.paymentMode === "PREPAID") {
      parcel = await markPrepaidExpiredIfNeeded(parcel) as any;
      if (parcel.paymentStatus === "EXPIRED") {
        throw httpError(400, "Prepaid booking has expired (24-hour payment window). It cannot be received or processed.");
      }
      if (parcel.paymentStatus !== "PAID") {
        throw httpError(400, "Prepaid parcel cannot be processed before payment is verified as PAID");
      }
    }

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    const currentParcel = parcel!;
    const previousStatus = currentParcel.parcelStatus;
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: "BOOKED", ...(currentParcel.paymentMode === "PREPAID" ? { paymentStatus: "PAID" } : {}) },
      { $set: { parcelStatus: "RECEIVED_AT_ORIGIN", currentBranchId: new mongoose.Types.ObjectId(branchId) } },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status/payment changed. Please refresh and try again.");

    await appendHistoryOrRollback({
      updated,
      previousStatus,
      previousFields: { currentBranchId: currentParcel.currentBranchId ?? null },
      history: {
        parcelId: updated._id, trackingId: updated.trackingId, status: "RECEIVED_AT_ORIGIN",
        note: "Parcel received at origin branch.",
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      },
    });
    return updated.toObject();
  },

  async dispatchParcel(user: AuthUser, parcelId: string) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");
    if (idStr(parcel.currentBranchId) !== branchId || idStr(parcel.originBranchId) !== branchId) {
      throw httpError(403, "Only the current/origin branch operator can dispatch this parcel");
    }
    if (parcel.parcelStatus !== "RECEIVED_AT_ORIGIN") throw httpError(400, "Parcel must be RECEIVED_AT_ORIGIN before dispatch");
    if (idStr(parcel.originBranchId) === idStr(parcel.destinationBranchId)) {
      throw httpError(400, "Same-branch parcels do not require interbranch dispatch");
    }

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    const previousStatus = parcel.parcelStatus;
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: "RECEIVED_AT_ORIGIN", currentBranchId: new mongoose.Types.ObjectId(branchId) },
      { $set: { parcelStatus: "DISPATCHED" } },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status changed. Please refresh and try again.");

    await appendHistoryOrRollback({
      updated,
      previousStatus,
      previousFields: { currentBranchId: parcel.currentBranchId ?? null },
      history: {
        parcelId: updated._id, trackingId: updated.trackingId, status: "DISPATCHED",
        note: "Parcel dispatched from branch toward destination.",
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      },
    });
    return updated.toObject();
  },

  async receiveAtDestination(user: AuthUser, parcelId: string) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");
    if (idStr(parcel.destinationBranchId) !== branchId) {
      throw httpError(403, "Only the destination branch operator can confirm arrival");
    }
    if (parcel.parcelStatus !== "DISPATCHED") {
      throw httpError(400, "Parcel is not in DISPATCHED state (or is same-branch and does not need arrival confirmation)");
    }

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    const previousStatus = parcel.parcelStatus;
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: "DISPATCHED", destinationBranchId: new mongoose.Types.ObjectId(branchId) },
      { $set: { parcelStatus: "RECEIVED_AT_DESTINATION", currentBranchId: new mongoose.Types.ObjectId(branchId) } },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status changed. Please refresh and try again.");

    await appendHistoryOrRollback({
      updated,
      previousStatus,
      previousFields: { currentBranchId: parcel.currentBranchId ?? null },
      history: {
        parcelId: updated._id, trackingId: updated.trackingId, status: "RECEIVED_AT_DESTINATION",
        note: "Parcel received at destination branch.",
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      },
    });
    return updated.toObject();
  },

  async markOutForDelivery(user: AuthUser, parcelId: string) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");
    if (idStr(parcel.destinationBranchId) !== branchId || idStr(parcel.currentBranchId) !== branchId) {
      throw httpError(403, "Only the destination branch operator can mark out for delivery");
    }
    const isSameBranch = idStr(parcel.originBranchId) === idStr(parcel.destinationBranchId);
    const allowed = isSameBranch ? ["RECEIVED_AT_ORIGIN", "DELIVERY_FAILED"] : ["RECEIVED_AT_DESTINATION", "DELIVERY_FAILED"];
    if (!allowed.includes(parcel.parcelStatus)) {
      throw httpError(400, `Parcel cannot be marked out for delivery from status ${parcel.parcelStatus}`);
    }
    if (parcel.parcelStatus === "DELIVERY_FAILED" && (parcel.deliveryAttemptCount ?? 0) >= 3) {
      throw httpError(400, "Maximum delivery attempts reached. Admin review required.");
    }

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    const previousStatus = parcel.parcelStatus;
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: parcel.parcelStatus, destinationBranchId: new mongoose.Types.ObjectId(branchId) },
      { $set: { parcelStatus: "OUT_FOR_DELIVERY", currentBranchId: new mongoose.Types.ObjectId(branchId) } },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status changed. Please refresh and try again.");

    await appendHistoryOrRollback({
      updated,
      previousStatus,
      previousFields: { currentBranchId: parcel.currentBranchId ?? null },
      history: {
        parcelId: updated._id, trackingId: updated.trackingId, status: "OUT_FOR_DELIVERY",
        note: "Parcel is out for delivery.",
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      },
    });
    return updated.toObject();
  },

  async markDelivered(user: AuthUser, parcelId: string, payload: unknown) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const body = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");
    if (idStr(parcel.destinationBranchId) !== branchId) throw httpError(403, "Only the destination branch operator can mark delivered");
    if (parcel.parcelStatus !== "OUT_FOR_DELIVERY") throw httpError(400, "Parcel must be OUT_FOR_DELIVERY before delivery completion");

    let codCollectedAmount: number | null = null;
    if (parcel.paymentMode === "COD") {
      codCollectedAmount = asPositiveInt(body.codCollectedAmount, "codCollectedAmount");
      if (codCollectedAmount < parcel.totalPayable) {
        throw httpError(400, "COD collected amount must be sufficient (>= total payable)");
      }
    }

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    const set: Record<string, unknown> = {
      parcelStatus: "DELIVERED",
      currentBranchId: new mongoose.Types.ObjectId(branchId),
      deliveredAt: new Date(),
    };
    if (parcel.paymentMode === "COD") {
      set.codCollectedAmount = codCollectedAmount;
      set.paymentStatus = "COD_COLLECTED";
      set.paidAt = new Date();
    }

    const previousStatus = parcel.parcelStatus;
    const previousFields: Record<string, unknown> = {
      currentBranchId: parcel.currentBranchId ?? null,
      deliveredAt: parcel.deliveredAt ?? null,
      codCollectedAmount: (parcel as any).codCollectedAmount ?? null,
      paymentStatus: parcel.paymentStatus,
      paidAt: parcel.paidAt ?? null,
    };
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: "OUT_FOR_DELIVERY", destinationBranchId: new mongoose.Types.ObjectId(branchId) },
      { $set: set },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status changed. Please refresh and try again.");

    await appendHistoryOrRollback({
      updated,
      previousStatus,
      previousFields,
      history: {
        parcelId: updated._id, trackingId: updated.trackingId, status: "DELIVERED",
        note: parcel.paymentMode === "COD" ? "Parcel delivered and COD collected." : "Parcel delivered successfully.",
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      },
    });
    return updated.toObject();
  },

  async markDeliveryFailed(user: AuthUser, parcelId: string, payload: unknown) {
    const branchId = ensureOperatorBranch(user);
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const body = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
    const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim() : "Delivery attempt failed";
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");
    if (idStr(parcel.destinationBranchId) !== branchId) throw httpError(403, "Only the destination branch operator can record delivery failure");
    if (parcel.parcelStatus !== "OUT_FOR_DELIVERY") throw httpError(400, "Parcel must be OUT_FOR_DELIVERY before marking failed");
    if ((parcel.deliveryAttemptCount ?? 0) >= 3) throw httpError(400, "Maximum delivery attempts already reached");

    const branch = await Branch.findById(branchId);
    if (!branch) throw httpError(400, "Assigned branch not found");

    // Atomic guard prevents >3 attempts under concurrency.
    const previousStatus = parcel.parcelStatus;
    const updated = await Parcel.findOneAndUpdate(
      { _id: parcelId, parcelStatus: "OUT_FOR_DELIVERY", deliveryAttemptCount: { $lt: 3 }, destinationBranchId: new mongoose.Types.ObjectId(branchId) },
      { $set: { parcelStatus: "DELIVERY_FAILED", currentBranchId: new mongoose.Types.ObjectId(branchId) }, $inc: { deliveryAttemptCount: 1 } },
      { new: true }
    );
    if (!updated) throw httpError(409, "Parcel status changed or max attempts reached. Please refresh.");

    const attempts = updated.deliveryAttemptCount ?? 0;
    const note = attempts >= 3
      ? `Delivery failed (${reason}). Attempt ${attempts}/3. Max attempts reached; admin review required.`
      : `Delivery failed (${reason}). Attempt ${attempts}/3.`;

    try {
      await TrackingHistory.create({
        parcelId: updated._id, trackingId: updated.trackingId, status: "DELIVERY_FAILED",
        note,
        location: branchLocation(branch), branchId: branch._id,
        actorUserId: user.id, actorRole: "OPERATOR", isPublic: true,
      });
    } catch (err) {
      // Compensation: revert status and attempt increment (standalone MongoDB safe).
      await Parcel.updateOne({ _id: updated._id, parcelStatus: "DELIVERY_FAILED" }, { $set: { parcelStatus: previousStatus, currentBranchId: parcel.currentBranchId ?? null }, $inc: { deliveryAttemptCount: -1 } }).catch(() => undefined);
      const e = httpError(500, "Delivery failure could not be recorded. Please retry.");
      (e as any).cause = err;
      throw e;
    }
    return updated.toObject();
  },

  // --- Public tracking ---
  async getPublicTracking(trackingIdRaw: unknown) {
    const trackingId = requireText(trackingIdRaw, "trackingId");
    const parcel = await Parcel.findOne({ trackingId }).lean();
    if (!parcel) throw httpError(404, "Parcel not found for this tracking ID");

    const [origin, destination, current, history] = await Promise.all([
      Branch.findById(parcel.originBranchId).select("name district area").lean(),
      Branch.findById(parcel.destinationBranchId).select("name district area").lean(),
      parcel.currentBranchId ? Branch.findById(parcel.currentBranchId).select("name district area").lean() : Promise.resolve(null),
      TrackingHistory.find({ trackingId: parcel.trackingId, isPublic: true })
        .sort({ createdAt: 1 })
        .select("status location createdAt")
        .lean(),
    ]);

    return {
      trackingId: parcel.trackingId,
      parcelStatus: parcel.parcelStatus,
      category: parcel.category,
      paymentMode: parcel.paymentMode,
      bookedAt: parcel.createdAt,
      deliveredAt: parcel.deliveredAt ?? null,
      originBranch: origin ? { name: origin.name, district: origin.district, area: origin.area } : null,
      destinationBranch: destination ? { name: destination.name, district: destination.district, area: destination.area } : null,
      currentBranch: current ? { name: current.name, district: current.district, area: current.area } : null,
      timeline: toPublicTrackingTimeline(history),
    };
  },

  // --- Admin failed-delivery handling (minimal) ---
  async listAdminProblemParcels(query: { page?: unknown; limit?: unknown } = {}) {
    const filter = { parcelStatus: "DELIVERY_FAILED" as const };
    const page = parsePositiveInt(query.page, 1, "page");
    const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
    const skip = (page - 1) * limit;

    const [total, parcels] = await Promise.all([
      Parcel.countDocuments(filter),
      Parcel.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return {
      parcels,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getAdminParcelDetail(parcelId: string) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const parcel = await Parcel.findById(parcelId).lean();
    if (!parcel) throw httpError(404, "Parcel not found");
    const history = await TrackingHistory.find({ parcelId: parcel._id }).sort({ createdAt: 1 }).lean();
    return { parcel, history };
  },

  /**
   * Complete, sanitized admin view of a single parcel. Uses explicit field
   * selection for every collection so internal payment credentials, gateway
   * payloads, passwords, and session data can never leak through this DTO.
   */
  async getAdminParcelDetailView(parcelId: string) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");

    const parcel = await Parcel.findById(parcelId)
      .select(
        "trackingId customerId sender receiver originBranchId destinationBranchId currentBranchId category description weightKg declaredValue deliveryInstructions paymentMode parcelStatus deliveryCharge codCollectionAmount totalPayable paymentStatus deliveryAttemptCount codCollectedAmount paymentDeadlineAt paidAt paidTransactionId deliveredAt cancelledAt cancelledBy cancelReason createdAt updatedAt"
      )
      .lean();
    if (!parcel) throw httpError(404, "Parcel not found");

    const [history, payments, paymentSummaryAgg] = await Promise.all([
      TrackingHistory.find({ parcelId: parcel._id })
        .sort({ createdAt: 1 })
        .select("status note location branchId actorUserId actorRole isPublic createdAt")
        .lean(),
      Payment.find({ parcelId: parcel._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .select(
          "transactionId amount currency paymentMethod gatewayName status purpose failureReason paidAt expiresAt createdAt"
        )
        .lean(),
      Payment.aggregate<{
        _id: null;
        total: number;
        paid: number;
        failed: number;
        totalPaidAmount: number;
      }>([
        { $match: { parcelId: parcel._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            paid: {
              $sum: { $cond: [{ $eq: ["$status", "PAID"] }, 1, 0] },
            },
            failed: {
              $sum: {
                $cond: [
                  { $in: ["$status", ["FAILED", "CANCELLED", "EXPIRED"]] },
                  1,
                  0,
                ],
              },
            },
            totalPaidAmount: {
              $sum: {
                $cond: [{ $eq: ["$status", "PAID"] }, "$amount", 0],
              },
            },
          },
        },
      ]),
    ]);

    const branchIds = new Set<string>();
    for (const value of [
      parcel.originBranchId,
      parcel.destinationBranchId,
      parcel.currentBranchId,
    ]) {
      if (value) branchIds.add(String(value));
    }
    for (const entry of history) {
      if (entry.branchId) branchIds.add(String(entry.branchId));
    }

    const userIds = new Set<string>();
    for (const value of [parcel.customerId, parcel.cancelledBy]) {
      if (value && ObjectId.isValid(value)) userIds.add(value);
    }
    for (const entry of history) {
      if (entry.actorUserId && ObjectId.isValid(entry.actorUserId)) {
        userIds.add(entry.actorUserId);
      }
    }

    const [branchDocs, userDocs] = await Promise.all([
      branchIds.size > 0
        ? Branch.find({ _id: { $in: Array.from(branchIds) } })
            .select("name branchCode district area")
            .lean()
        : Promise.resolve([]),
      userIds.size > 0
        ? usersCollection()
            .find(
              { _id: { $in: Array.from(userIds).map((id) => new ObjectId(id)) } },
              {
                projection: {
                  _id: 1,
                  name: 1,
                  email: 1,
                  phone: 1,
                  status: 1,
                },
              }
            )
            .toArray()
        : Promise.resolve([]),
    ]);

    const branchMap = new Map<
      string,
      {
        id: string;
        name: string;
        branchCode: string;
        district: string;
        area: string;
      }
    >();
    for (const branch of branchDocs) {
      branchMap.set(String(branch._id), {
        id: String(branch._id),
        name: branch.name ?? "",
        branchCode: branch.branchCode ?? "",
        district: branch.district ?? "",
        area: branch.area ?? "",
      });
    }

    const userMap = new Map<
      string,
      {
        id: string;
        name: string;
        email: string;
        phone: string;
        status: string;
      }
    >();
    for (const user of userDocs) {
      userMap.set(String(user._id), {
        id: String(user._id),
        name: String(user.name ?? ""),
        email: String(user.email ?? ""),
        phone: String(user.phone ?? ""),
        status: String(user.status ?? ""),
      });
    }

    const toActorRef = (id: string) => {
      const user = userMap.get(id);
      return user ? { id: user.id, name: user.name } : null;
    };

    const safeHistory = history.map((entry) => ({
      id: String(entry._id),
      status: entry.status,
      note: entry.note ?? "",
      location: entry.location,
      branch: entry.branchId
        ? branchMap.get(String(entry.branchId)) ?? null
        : null,
      actorRole: entry.actorRole ?? null,
      actor: entry.actorUserId ? toActorRef(String(entry.actorUserId)) : null,
      isPublic: Boolean(entry.isPublic),
      createdAt: entry.createdAt ?? null,
    }));

    const failedEntries = safeHistory.filter(
      (entry) => entry.status === "DELIVERY_FAILED"
    );
    const lastFailure = failedEntries[failedEntries.length - 1] ?? null;
    const summary = paymentSummaryAgg[0] ?? {};
    const customer = userMap.get(String(parcel.customerId ?? "")) ?? null;
    const cancelledBy = parcel.cancelledBy
      ? toActorRef(String(parcel.cancelledBy))
      : null;

    return {
      parcel: {
        id: String(parcel._id),
        trackingId: parcel.trackingId,
        parcelStatus: parcel.parcelStatus,
        category: parcel.category,
        weightKg: parcel.weightKg,
        description: parcel.description ?? "",
        declaredValue: parcel.declaredValue ?? 0,
        deliveryInstructions: parcel.deliveryInstructions ?? "",
        paymentMode: parcel.paymentMode,
        paymentStatus: parcel.paymentStatus,
        deliveryCharge: parcel.deliveryCharge,
        codCollectionAmount: parcel.codCollectionAmount ?? 0,
        totalPayable: parcel.totalPayable,
        codCollectedAmount: parcel.codCollectedAmount ?? null,
        deliveryAttemptCount: parcel.deliveryAttemptCount ?? 0,
        paymentDeadlineAt: parcel.paymentDeadlineAt ?? null,
        paidAt: parcel.paidAt ?? null,
        paidTransactionId: parcel.paidTransactionId ?? null,
        deliveredAt: parcel.deliveredAt ?? null,
        createdAt: parcel.createdAt ?? null,
        updatedAt: parcel.updatedAt ?? null,
        sender: {
          name: parcel.sender.name,
          phone: parcel.sender.phone,
          address: parcel.sender.address,
          district: parcel.sender.district,
          area: parcel.sender.area,
        },
        receiver: {
          name: parcel.receiver.name,
          phone: parcel.receiver.phone,
          address: parcel.receiver.address,
          district: parcel.receiver.district,
          area: parcel.receiver.area,
        },
        customer,
        originBranch: branchMap.get(String(parcel.originBranchId)) ?? null,
        destinationBranch:
          branchMap.get(String(parcel.destinationBranchId)) ?? null,
        currentBranch: parcel.currentBranchId
          ? branchMap.get(String(parcel.currentBranchId)) ?? null
          : null,
        resolution: {
          cancelledAt: parcel.cancelledAt ?? null,
          cancelReason: parcel.cancelReason ?? null,
          cancelledBy,
        },
        failure: {
          attemptCount: parcel.deliveryAttemptCount ?? 0,
          maxAttempts: 3,
          lastFailedAt: lastFailure?.createdAt ?? null,
          lastNote: lastFailure?.note || null,
          lastLocation: lastFailure?.location ?? null,
        },
      },
      actions: getAdminResolutionActions(parcel.parcelStatus),
      paymentSummary: {
        gatewayPaymentCount: summary.total ?? 0,
        paidCount: summary.paid ?? 0,
        failedCount: summary.failed ?? 0,
        totalPaidAmount: summary.totalPaidAmount ?? 0,
        recentStatus: payments[0]?.status ?? null,
      },
      payments: payments.map((payment) => ({
        id: String(payment._id),
        transactionId: payment.transactionId,
        amount: payment.amount,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        gatewayName: payment.gatewayName,
        status: payment.status,
        purpose: payment.purpose,
        failureReason: payment.failureReason ?? null,
        paidAt: payment.paidAt ?? null,
        expiresAt: payment.expiresAt ?? null,
        createdAt: payment.createdAt ?? null,
      })),
      history: safeHistory,
    };
  },

  async adminResolveFailedParcel(admin: AuthUser, parcelId: string, payload: unknown) {
    if (!ObjectId.isValid(parcelId)) throw httpError(400, "Invalid parcel id");
    const body = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
    const action = body.action;
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : "";
    const parcel = await Parcel.findById(parcelId);
    if (!parcel) throw httpError(404, "Parcel not found");

    if (action === "CANCEL") {
      if (!getAdminResolutionActions(parcel.parcelStatus).canCancel) {
        throw httpError(400, "Parcel is not eligible for admin cancellation");
      }
      if (parcel.parcelStatus === "DELIVERY_FAILED" && (parcel.deliveryAttemptCount ?? 0) < 3 && !note) {
        // allow admin cancel before 3 attempts only with explicit action; note optional but action explicit
      }
      const reason = note || "Cancelled by admin (failed delivery / manual resolution)";
      const previousStatus = parcel.parcelStatus;
      const updated = await Parcel.findOneAndUpdate(
        { _id: parcelId, parcelStatus: parcel.parcelStatus },
        { $set: { parcelStatus: "CANCELLED", cancelledAt: new Date(), cancelledBy: admin.id, cancelReason: reason } },
        { new: true }
      );
      if (!updated) throw httpError(409, "Parcel status changed. Please refresh.");
      await appendHistoryOrRollback({
        updated,
        previousStatus,
        previousFields: { cancelledAt: parcel.cancelledAt ?? null, cancelledBy: parcel.cancelledBy ?? null, cancelReason: parcel.cancelReason ?? null },
        history: {
          parcelId: updated._id, trackingId: updated.trackingId, status: "CANCELLED",
          note: reason,
          location: "Admin resolution",
          branchId: (updated.currentBranchId as any) ?? null,
          actorUserId: admin.id, actorRole: "ADMIN", isPublic: true,
        },
      });
      return updated.toObject();
    }

    if (action === "RETURN_TO_BRANCH") {
      // Minimal documented manual resolution: mark as received at destination/current branch for manual handling.
      // No automated return workflow; this just records an admin resolution note and keeps parcel at destination.
      if (!getAdminResolutionActions(parcel.parcelStatus).canReturnToBranch) {
        throw httpError(400, "Only failed-delivery parcels can be resolved this way");
      }
      const dest = await Branch.findById(parcel.destinationBranchId);
      const previousStatus = parcel.parcelStatus;
      const updated = await Parcel.findOneAndUpdate(
        { _id: parcelId, parcelStatus: "DELIVERY_FAILED" },
        { $set: { parcelStatus: "RECEIVED_AT_DESTINATION", currentBranchId: parcel.destinationBranchId } },
        { new: true }
      );
      if (!updated) throw httpError(409, "Parcel status changed. Please refresh.");
      await appendHistoryOrRollback({
        updated,
        previousStatus,
        previousFields: { currentBranchId: parcel.currentBranchId ?? null },
        history: {
          parcelId: updated._id, trackingId: updated.trackingId, status: "RECEIVED_AT_DESTINATION",
          note: note || "Admin resolution: returned/held at destination branch for manual handling (no automated return).",
          location: dest ? branchLocation(dest) : "Destination branch",
          branchId: (updated.destinationBranchId as any) ?? null,
          actorUserId: admin.id, actorRole: "ADMIN", isPublic: true,
        },
      });
      return updated.toObject();
    }

    throw httpError(400, "action must be CANCEL or RETURN_TO_BRANCH");
  },
};
