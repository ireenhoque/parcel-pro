import { isIP } from "node:net";
import type { Request } from "express";
import { AuditLog } from "./audit.model.js";
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type AuditAction,
  type AuditActorRole,
  type AuditEntityType,
  type AuditMetadata,
  type AuditMetadataValue,
} from "./audit.types.js";
import type { AuthUser } from "../user/user.types.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const MAX_TEXT = 500;
const MAX_STRING_VALUE = 300;
const MAX_METADATA_KEYS = 25;

/**
 * Defense-in-depth: metadata is supplied explicitly by event builders, but
 * this filter guarantees that a secret-looking key or nested object can never
 * reach the audit collection. Raw request bodies are never accepted.
 */
const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|session|cookie|authorization|credential|api[_-]?key|val[_-]?id|session[_-]?key|card|cvv|cvc|otp|pin|store[_-]?pass)/i;

const cleanText = (value: unknown, max = MAX_TEXT): string => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
};

const cleanMetadataValue = (
  value: unknown
): AuditMetadataValue | undefined => {
  if (value === null) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > MAX_STRING_VALUE
      ? trimmed.slice(0, MAX_STRING_VALUE)
      : trimmed;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === "boolean") return value;

  // Nested objects and arrays are intentionally dropped so an accidental raw
  // body or nested credential structure cannot be persisted.
  return undefined;
};

export const sanitizeAuditMetadata = (
  input: unknown
): AuditMetadata => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  const output: AuditMetadata = {};
  let count = 0;

  for (const [rawKey, rawValue] of Object.entries(
    input as Record<string, unknown>
  )) {
    if (count >= MAX_METADATA_KEYS) break;

    const key = cleanText(rawKey, 60);
    if (!key || SENSITIVE_KEY_PATTERN.test(key)) continue;

    const value = cleanMetadataValue(rawValue);
    if (value === undefined) continue;

    output[key] = value;
    count += 1;
  }

  return output;
};

export const normalizeIpAddress = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return null;
  return isIP(trimmed) ? trimmed : null;
};

export const requestIp = (req: Request): string | null =>
  normalizeIpAddress(req.ip ?? req.socket?.remoteAddress);

export interface AuditActor {
  id?: string | null;
  name?: string | null;
  role: AuditActorRole;
}

export const actorFromUser = (
  user: AuthUser | null | undefined
): AuditActor => ({
  id: user?.id ?? null,
  name: user?.name ?? null,
  role: user?.role ?? "SYSTEM",
});

export interface RecordAuditInput {
  actor?: AuditActor | null;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  description: string;
  metadata?: unknown;
  ipAddress?: string | null;
  eventKey?: string | null;
}

const isDuplicateKeyError = (error: unknown): boolean =>
  Boolean(
    error &&
      typeof error === "object" &&
      (error as { code?: unknown }).code === 11000
  );

export const recordAudit = async (
  input: RecordAuditInput
): Promise<void> => {
  const actor = input.actor ?? { role: "SYSTEM" as const };
  const eventKey = cleanText(input.eventKey, 200);

  const doc: Record<string, unknown> = {
    actorUserId: actor.id ? cleanText(actor.id, 200) : null,
    actorName: actor.name ? cleanText(actor.name, 200) : null,
    actorRole: actor.role,
    action: input.action,
    entityType: input.entityType,
    entityId: cleanText(input.entityId, 200),
    description: cleanText(input.description, MAX_TEXT),
    metadata: sanitizeAuditMetadata(input.metadata),
    ipAddress: normalizeIpAddress(input.ipAddress),
  };

  if (eventKey) doc.eventKey = eventKey;

  try {
    await AuditLog.create(doc);
  } catch (error) {
    // Gateway callbacks are retried. A duplicate idempotency key means the
    // audit entry already exists, which is a successful outcome.
    if (eventKey && isDuplicateKeyError(error)) return;
    throw error;
  }
};

/**
 * Critical mutations use this writer. If the audit record cannot be saved the
 * request fails instead of returning a silent success. The business change may
 * already have been applied, so the message asks the caller to verify state
 * before retrying (see docs/SECURITY_DESIGN.md).
 */
export const recordAuditOrThrow = async (
  input: RecordAuditInput
): Promise<void> => {
  try {
    await recordAudit(input);
  } catch (error) {
    const failure = httpError(
      500,
      "The action completed but the audit record could not be saved. Verify the current state before retrying."
    );
    (failure as Error & { cause?: unknown }).cause = error;
    throw failure;
  }
};

export interface AuditLogQuery {
  actor?: unknown;
  action?: unknown;
  entityType?: unknown;
  entityId?: unknown;
  search?: unknown;
  from?: unknown;
  to?: unknown;
  page?: unknown;
  limit?: unknown;
}

const parsePositiveInt = (
  value: unknown,
  fallback: number,
  field: string
): number => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return parsed;
};

const parseDateInput = (
  value: unknown,
  field: string,
  endOfDay = false
): Date | null => {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) {
    throw httpError(400, `${field} must be a valid date`);
  }
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isAuditAction = (value: string): value is AuditAction =>
  (AUDIT_ACTIONS as readonly string[]).includes(value);

const isAuditEntityType = (value: string): value is AuditEntityType =>
  (AUDIT_ENTITY_TYPES as readonly string[]).includes(value);

export const buildAuditLogFilter = (
  query: AuditLogQuery
): Record<string, unknown> => {
  const conditions: Record<string, unknown>[] = [];

  if (typeof query.action === "string" && query.action.trim()) {
    const action = query.action.trim();
    if (!isAuditAction(action)) {
      throw httpError(400, "action filter is not a recognized audit action");
    }
    conditions.push({ action });
  }

  if (typeof query.entityType === "string" && query.entityType.trim()) {
    const entityType = query.entityType.trim();
    if (!isAuditEntityType(entityType)) {
      throw httpError(400, "entityType filter is not recognized");
    }
    conditions.push({ entityType });
  }

  if (typeof query.entityId === "string" && query.entityId.trim()) {
    conditions.push({ entityId: cleanText(query.entityId, 200) });
  }

  if (typeof query.actor === "string" && query.actor.trim()) {
    const actor = query.actor.trim();
    const actorRegex = { $regex: escapeRegex(actor), $options: "i" };
    conditions.push({
      $or: [{ actorUserId: actor }, { actorName: actorRegex }],
    });
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const escaped = escapeRegex(query.search.trim());
    const regex = { $regex: escaped, $options: "i" };
    conditions.push({
      $or: [
        { description: regex },
        { actorName: regex },
        { entityId: regex },
        { actorUserId: regex },
      ],
    });
  }

  const fromDate = parseDateInput(query.from, "from");
  const toDate = parseDateInput(query.to, "to", true);
  if (fromDate && toDate && fromDate > toDate) {
    throw httpError(400, "from date cannot be after to date");
  }
  if (fromDate || toDate) {
    conditions.push({
      createdAt: {
        ...(fromDate ? { $gte: fromDate } : {}),
        ...(toDate ? { $lte: toDate } : {}),
      },
    });
  }

  if (conditions.length === 0) return {};
  if (conditions.length === 1) return conditions[0];
  return { $and: conditions };
};

interface AuditLogDocument {
  _id: unknown;
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole: AuditActorRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  description: string;
  metadata?: unknown;
  ipAddress?: string | null;
  createdAt?: Date;
}

export interface AuditLogDto {
  id: string;
  actorUserId: string | null;
  actorName: string | null;
  actorRole: AuditActorRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  description: string;
  metadata: AuditMetadata;
  ipAddress: string | null;
  createdAt: Date | null;
}

const toAuditLogDto = (doc: AuditLogDocument): AuditLogDto => ({
  id: String(doc._id),
  actorUserId: doc.actorUserId ?? null,
  actorName: doc.actorName ?? null,
  actorRole: doc.actorRole,
  action: doc.action,
  entityType: doc.entityType,
  entityId: doc.entityId,
  description: doc.description,
  metadata: sanitizeAuditMetadata(doc.metadata),
  ipAddress: doc.ipAddress ?? null,
  createdAt: doc.createdAt ?? null,
});

export const listAuditLogs = async (query: AuditLogQuery) => {
  const filter = buildAuditLogFilter(query);

  const page = parsePositiveInt(query.page, 1, "page");
  const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
  const skip = (page - 1) * limit;

  const [total, docs] = await Promise.all([
    AuditLog.countDocuments(filter),
    AuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  return {
    logs: (docs as unknown as AuditLogDocument[]).map(toAuditLogDto),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};
