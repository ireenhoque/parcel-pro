import type { UserRole } from "../user/user.types.js";

/**
 * Actions recorded by the application. Adding a new audited action requires
 * updating this list so the model enum and query filters stay in sync.
 */
export const AUDIT_ACTIONS = [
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
  "PARCEL_RECEIVED_AT_ORIGIN",
  "PARCEL_DISPATCHED",
  "PARCEL_RECEIVED_AT_DESTINATION",
  "PARCEL_OUT_FOR_DELIVERY",
  "PARCEL_DELIVERED",
  "PARCEL_DELIVERY_FAILED",
  "PARCEL_RESOLVED",
  "PAYMENT_COMPLETED",
  "PAYMENT_FAILED",
  "PAYMENT_CANCELLED",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_ENTITY_TYPES = [
  "USER",
  "BRANCH",
  "PRICING",
  "PARCEL",
  "PAYMENT",
] as const;

export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

/**
 * System-initiated events (for example verified gateway callbacks) have no
 * authenticated user, so SYSTEM is a supported actor role in audit records.
 */
export type AuditActorRole = UserRole | "SYSTEM";

export type AuditMetadataValue = string | number | boolean | null;

export type AuditMetadata = Record<string, AuditMetadataValue>;

export interface IAuditLog {
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole: AuditActorRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  description: string;
  metadata: AuditMetadata;
  ipAddress?: string | null;
  /**
   * Internal idempotency key used to avoid duplicate rows when a gateway
   * retries a callback. Never exposed by the admin API.
   */
  eventKey?: string | null;
  createdAt: Date;
}
