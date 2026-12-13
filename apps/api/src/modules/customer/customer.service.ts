import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import { toSafeUser } from "../user/user.service.js";
import type { AuthUser } from "../user/user.types.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const usersCollection = () => mongoose.connection.getClient().db().collection("user");

const MAX_NAME_LENGTH = 120;
const MAX_PHONE_INPUT_LENGTH = 32;

const PROFILE_FIELDS = ["name", "phone"] as const;

export type CustomerProfileField = (typeof PROFILE_FIELDS)[number];

export type CustomerProfileUpdate = Partial<Record<CustomerProfileField, string>>;

export interface CustomerProfileResult {
  user: AuthUser;
  changedFields: CustomerProfileField[];
}

const normalizeName = (value: unknown): string => {
  if (typeof value !== "string") {
    throw httpError(400, "name must be a string");
  }

  const name = value.trim().replace(/\s+/g, " ");
  if (!name) {
    throw httpError(400, "name is required");
  }
  if (name.length > MAX_NAME_LENGTH) {
    throw httpError(400, `name must be at most ${MAX_NAME_LENGTH} characters`);
  }

  return name;
};

/**
 * Normalizes Bangladeshi mobile numbers to the canonical `01XXXXXXXXX` form.
 * Accepts common separators and the `+880` / `880` country-code prefixes.
 */
export const normalizeCustomerPhone = (value: unknown): string => {
  if (typeof value !== "string") {
    throw httpError(400, "phone must be a string");
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw httpError(400, "phone is required");
  }
  if (trimmed.length > MAX_PHONE_INPUT_LENGTH) {
    throw httpError(400, "phone must be a valid Bangladeshi mobile number");
  }

  let digits = trimmed.replace(/[\s()\-]/g, "");
  if (digits.startsWith("+880")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("880")) {
    digits = digits.slice(3);
  }
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (!/^1[3-9]\d{8}$/.test(digits)) {
    throw httpError(400, "phone must be a valid Bangladeshi mobile number");
  }

  return `0${digits}`;
};

/**
 * Only `name` and `phone` are accepted. Any other key (including email, role,
 * status, employeeId, branchId, or arbitrary mass-assignment fields) is
 * rejected instead of silently ignored.
 */
export const parseCustomerProfileUpdate = (
  payload: unknown
): CustomerProfileUpdate => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw httpError(400, "Request body is required");
  }

  const body = payload as Record<string, unknown>;
  const invalidFields = Object.keys(body).filter(
    (key) => key !== "name" && key !== "phone"
  );

  if (invalidFields.length > 0) {
    throw httpError(400, "Only name and phone can be updated");
  }

  const update: CustomerProfileUpdate = {};
  if (body.name !== undefined) {
    update.name = normalizeName(body.name);
  }
  if (body.phone !== undefined) {
    update.phone = normalizeCustomerPhone(body.phone);
  }

  if (update.name === undefined && update.phone === undefined) {
    throw httpError(400, "At least one of name or phone is required");
  }

  return update;
};

/**
 * Updates the authenticated customer's own profile. The user id is always
 * supplied by the server-side session; the role is re-checked against the
 * database so a stale or forged frontend value cannot bypass authorization.
 */
export const updateCustomerProfile = async (
  userId: string,
  payload: unknown
): Promise<CustomerProfileResult> => {
  if (!ObjectId.isValid(userId)) {
    throw httpError(401, "Authentication required");
  }

  const update = parseCustomerProfileUpdate(payload);
  const objectId = new ObjectId(userId);

  const target = await usersCollection().findOne({ _id: objectId });
  if (!target) {
    throw httpError(404, "User not found");
  }

  const role = target.role ?? "CUSTOMER";
  if (role !== "CUSTOMER") {
    throw httpError(403, "This endpoint is for customer accounts only");
  }

  const changedFields = PROFILE_FIELDS.filter((field) => {
    const nextValue = update[field];
    if (nextValue === undefined) return false;

    const currentValue =
      typeof target[field] === "string" ? (target[field] as string) : null;
    return nextValue !== currentValue;
  });

  if (changedFields.length === 0) {
    return { user: toSafeUser(target), changedFields };
  }

  const set: Record<string, unknown> = { updatedAt: new Date() };
  for (const field of changedFields) {
    set[field] = update[field];
  }

  await usersCollection().updateOne({ _id: objectId }, { $set: set });

  const updated = await usersCollection().findOne({ _id: objectId });
  if (!updated) {
    throw httpError(500, "Profile was updated but could not be loaded");
  }

  return { user: toSafeUser(updated), changedFields };
};
