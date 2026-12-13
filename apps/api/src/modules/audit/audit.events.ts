import type { Request } from "express";
import type { AuthUser } from "../user/user.types.js";
import {
  actorFromUser,
  recordAuditOrThrow,
  requestIp,
  type AuditActor,
} from "./audit.service.js";
import type {
  AuditAction,
  AuditEntityType,
  AuditMetadataValue,
} from "./audit.types.js";

export interface AuditEvent {
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  description: string;
  metadata?: Record<string, AuditMetadataValue | undefined>;
  eventKey?: string;
  /** Used for system/gateway events that have no authenticated user. */
  actor?: AuditActor;
}

export const systemAuditActor = (name: string): AuditActor => ({
  id: null,
  name,
  role: "SYSTEM",
});

/**
 * Writes an audit event for a critical mutation. Throws if the record cannot
 * be persisted so the caller never returns a silent success.
 */
export const commitAudit = async (
  req: Request,
  user: AuthUser | null | undefined,
  event: AuditEvent
): Promise<void> => {
  await recordAuditOrThrow({
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    description: event.description,
    metadata: event.metadata ?? {},
    eventKey: event.eventKey,
    actor: event.actor ?? actorFromUser(user),
    ipAddress: requestIp(req),
  });
};

interface AuditUserLike {
  id: string;
  name?: string | null;
  role?: string | null;
  status?: string | null;
  branchId?: string | null;
}

const userId = (user: AuditUserLike): string => user.id || "unknown";

export const userOperatorCreatedEvent = (
  target: AuditUserLike
): AuditEvent => ({
  action: "USER_OPERATOR_CREATED",
  entityType: "USER",
  entityId: userId(target),
  description: `Created operator account for ${target.name || "operator"}`,
  metadata: {
    role: target.role ?? "OPERATOR",
    branchId: target.branchId ?? null,
  },
});

export const userStatusChangedEvent = (
  target: AuditUserLike
): AuditEvent => {
  const suspended = target.status === "SUSPENDED";
  return {
    action: suspended ? "USER_SUSPENDED" : "USER_REACTIVATED",
    entityType: "USER",
    entityId: userId(target),
    description: `${suspended ? "Suspended" : "Reactivated"} user account for ${target.name || "user"}`,
    metadata: {
      role: target.role ?? null,
      status: target.status ?? null,
    },
  };
};

export const userBranchReassignedEvent = (
  target: AuditUserLike
): AuditEvent => ({
  action: "USER_BRANCH_REASSIGNED",
  entityType: "USER",
  entityId: userId(target),
  description: `Reassigned operator branch for ${target.name || "operator"}`,
  metadata: {
    role: target.role ?? "OPERATOR",
    branchId: target.branchId ?? null,
  },
});

/**
 * Customer self-service profile update. Only the changed field names are
 * recorded; the new name and phone values are intentionally not stored.
 */
export const userProfileUpdatedEvent = (
  target: AuditUserLike,
  changedFields: string[]
): AuditEvent => ({
  action: "USER_PROFILE_UPDATED",
  entityType: "USER",
  entityId: userId(target),
  description: "Updated own customer profile",
  metadata: {
    changedFields: changedFields.join(", ") || "none",
  },
});

interface AuditBranchLike {
  _id?: unknown;
  id?: string;
  name?: string | null;
  branchCode?: string | null;
  isActive?: boolean | null;
}

const branchId = (branch: AuditBranchLike): string =>
  String(branch._id ?? branch.id ?? "") || "unknown";

const branchLabel = (branch: AuditBranchLike): string =>
  branch.branchCode || branch.name || branchId(branch);

export const branchCreatedEvent = (
  branch: AuditBranchLike
): AuditEvent => ({
  action: "BRANCH_CREATED",
  entityType: "BRANCH",
  entityId: branchId(branch),
  description: `Created branch ${branchLabel(branch)}`,
  metadata: {
    branchCode: branch.branchCode ?? null,
    isActive: branch.isActive ?? null,
  },
});

export const branchUpdatedEvent = (
  branch: AuditBranchLike,
  changedFields: string[]
): AuditEvent => ({
  action: "BRANCH_UPDATED",
  entityType: "BRANCH",
  entityId: branchId(branch),
  description: `Updated branch ${branchLabel(branch)}`,
  metadata: {
    branchCode: branch.branchCode ?? null,
    changedFields: changedFields.join(", ") || "none",
    isActive: branch.isActive ?? null,
  },
});

export const branchStatusChangedEvent = (
  branch: AuditBranchLike
): AuditEvent => {
  const active = branch.isActive === true;
  return {
    action: active ? "BRANCH_ACTIVATED" : "BRANCH_DEACTIVATED",
    entityType: "BRANCH",
    entityId: branchId(branch),
    description: `${active ? "Activated" : "Deactivated"} branch ${branchLabel(branch)}`,
    metadata: {
      branchCode: branch.branchCode ?? null,
      isActive: active,
    },
  };
};

interface AuditPricingLike {
  name?: string | null;
  currency?: string | null;
  isActive?: boolean | null;
}

export const pricingUpdatedEvent = (
  config: AuditPricingLike,
  changedFields: string[],
  changes: Record<string, AuditMetadataValue | undefined> = {}
): AuditEvent => ({
  action: "PRICING_UPDATED",
  entityType: "PRICING",
  entityId: "active",
  description: `Updated pricing configuration${config.name ? ` (${config.name})` : ""}`,
  metadata: {
    changedFields: changedFields.join(", ") || "none",
    currency: config.currency ?? null,
    isActive: config.isActive ?? null,
    ...changes,
  },
});

interface AuditParcelLike {
  _id?: unknown;
  id?: string;
  trackingId?: string | null;
  parcelStatus?: string | null;
  paymentMode?: string | null;
  codCollectedAmount?: number | null;
  deliveryAttemptCount?: number | null;
}

const parcelId = (parcel: AuditParcelLike): string =>
  String(parcel._id ?? parcel.id ?? "") || "unknown";

const parcelLabel = (parcel: AuditParcelLike): string =>
  parcel.trackingId || parcelId(parcel);

export const parcelCancelledEvent = (
  parcel: AuditParcelLike,
  source: "CUSTOMER" | "ADMIN"
): AuditEvent => ({
  action: "PARCEL_CANCELLED",
  entityType: "PARCEL",
  entityId: parcelId(parcel),
  description: `${source === "CUSTOMER" ? "Customer cancelled" : "Cancelled"} parcel ${parcelLabel(parcel)}`,
  metadata: {
    trackingId: parcel.trackingId ?? null,
    source,
    status: "CANCELLED",
    paymentMode: parcel.paymentMode ?? null,
  },
});

export type ParcelStatusAuditAction = Extract<
  AuditAction,
  | "PARCEL_RECEIVED_AT_ORIGIN"
  | "PARCEL_DISPATCHED"
  | "PARCEL_RECEIVED_AT_DESTINATION"
  | "PARCEL_OUT_FOR_DELIVERY"
  | "PARCEL_DELIVERED"
  | "PARCEL_DELIVERY_FAILED"
>;

const PARCEL_STATUS_DESCRIPTION: Record<ParcelStatusAuditAction, string> = {
  PARCEL_RECEIVED_AT_ORIGIN: "Parcel received at origin branch",
  PARCEL_DISPATCHED: "Parcel dispatched to destination branch",
  PARCEL_RECEIVED_AT_DESTINATION: "Parcel received at destination branch",
  PARCEL_OUT_FOR_DELIVERY: "Parcel marked out for delivery",
  PARCEL_DELIVERED: "Parcel delivered",
  PARCEL_DELIVERY_FAILED: "Parcel delivery failed",
};

export const parcelStatusChangedEvent = (
  action: ParcelStatusAuditAction,
  parcel: AuditParcelLike,
  extra: Record<string, AuditMetadataValue | undefined> = {}
): AuditEvent => ({
  action,
  entityType: "PARCEL",
  entityId: parcelId(parcel),
  description: `${PARCEL_STATUS_DESCRIPTION[action]} (${parcelLabel(parcel)})`,
  metadata: {
    trackingId: parcel.trackingId ?? null,
    status: parcel.parcelStatus ?? null,
    paymentMode: parcel.paymentMode ?? null,
    ...extra,
  },
});

export const parcelResolvedEvent = (
  parcel: AuditParcelLike,
  resolution: string,
  reason: string
): AuditEvent => ({
  action: "PARCEL_RESOLVED",
  entityType: "PARCEL",
  entityId: parcelId(parcel),
  description: `Admin resolved parcel ${parcelLabel(parcel)} (${resolution})`,
  metadata: {
    trackingId: parcel.trackingId ?? null,
    resolution,
    reason,
    status: parcel.parcelStatus ?? null,
  },
});

export interface PaymentAuditDetails {
  paymentId: string;
  transactionId?: string | null;
  parcelId?: string | null;
  trackingId?: string | null;
  amount?: number | null;
  currency?: string | null;
  paymentMethod?: string | null;
  status?: string | null;
  reason?: string | null;
}

const paymentDescription = (details: PaymentAuditDetails): string =>
  details.transactionId
    ? `transaction ${details.transactionId}`
    : `payment ${details.paymentId}`;

export const paymentCompletedEvent = (
  details: PaymentAuditDetails
): AuditEvent => ({
  action: "PAYMENT_COMPLETED",
  entityType: "PAYMENT",
  entityId: details.paymentId,
  description: `Completed payment for ${paymentDescription(details)}`,
  eventKey: `payment-completed:${details.paymentId}`,
  metadata: {
    transactionId: details.transactionId ?? null,
    parcelId: details.parcelId ?? null,
    trackingId: details.trackingId ?? null,
    amount: details.amount ?? null,
    currency: details.currency ?? null,
    paymentMethod: details.paymentMethod ?? null,
    status: "PAID",
  },
});

export const paymentFailedEvent = (
  details: PaymentAuditDetails,
  state: "FAILED" | "CANCELLED" | "EXPIRED"
): AuditEvent => ({
  action: state === "CANCELLED" ? "PAYMENT_CANCELLED" : "PAYMENT_FAILED",
  entityType: "PAYMENT",
  entityId: details.paymentId,
  description: `Payment ${state.toLowerCase()} for ${paymentDescription(details)}`,
  eventKey: `payment-${state.toLowerCase()}:${details.paymentId}`,
  metadata: {
    transactionId: details.transactionId ?? null,
    parcelId: details.parcelId ?? null,
    amount: details.amount ?? null,
    currency: details.currency ?? null,
    status: state,
    reason: details.reason ?? null,
  },
});
