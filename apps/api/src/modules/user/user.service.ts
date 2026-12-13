import mongoose from "mongoose";
import { ObjectId } from "mongodb";
import { getAuth } from "../../lib/auth.js";
import type { CsvExportPlan } from "../../lib/csv.js";
import { Branch } from "../branch/branch.model.js";
import { USER_CSV_HEADERS, toUserCsvRow } from "./user-csv.js";
import type { AccountStatus, AuthUser, UserRole } from "./user.types.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const usersCollection = () => mongoose.connection.getClient().db().collection("user");
const sessionsCollection = () => mongoose.connection.getClient().db().collection("session");

export const toSafeUser = (user: Record<string, unknown>): AuthUser => ({
  id: String(user._id),
  name: String(user.name ?? ""),
  email: String(user.email ?? ""),
  role: (user.role as UserRole) ?? "CUSTOMER",
  phone: (user.phone as string | null | undefined) ?? null,
  employeeId: (user.employeeId as string | null | undefined) ?? null,
  branchId: (user.branchId as string | null | undefined) ?? null,
  status: (user.status as AccountStatus) ?? "ACTIVE",
  createdAt: user.createdAt as Date | undefined,
  updatedAt: user.updatedAt as Date | undefined,
});

export interface CreateStaffInput {
  name: unknown;
  email: unknown;
  password: unknown;
  role: unknown;
  phone?: unknown;
  employeeId?: unknown;
  branchId?: unknown;
}

export interface ListUsersQuery {
  role?: unknown;
  status?: unknown;
  search?: unknown;
  page?: unknown;
  limit?: unknown;
}

export interface PaginatedUsers {
  users: AuthUser[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const requireText = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw httpError(400, `${field} is required`);
  }

  return value.trim();
};

const parsePositiveInt = (value: unknown, fallback: number, field: string): number => {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }

  return parsed;
};

export const createStaffUser = async (input: CreateStaffInput): Promise<AuthUser> => {
  if (input.role !== undefined && input.role !== "OPERATOR") {
    throw httpError(400, "Staff creation only supports OPERATOR accounts");
  }

  const role: UserRole = "OPERATOR";
  const name = requireText(input.name, "name");
  const email = requireText(input.email, "email").toLowerCase();
  const password = requireText(input.password, "password");

  if (password.length < 8) {
    throw httpError(400, "password must be at least 8 characters long");
  }

  const phone = requireText(input.phone, "phone");
  const employeeId = requireText(input.employeeId, "employeeId");
  const branchIdValue = requireText(input.branchId, "branchId");

  if (!ObjectId.isValid(branchIdValue)) {
    throw httpError(400, "branchId must reference an active branch");
  }

  const branch = await Branch.findById(branchIdValue);
  if (!branch || !branch.isActive) {
    throw httpError(400, "branchId must reference an active branch");
  }

  const branchId = branch._id.toString();

  const existingUser = await usersCollection().findOne({ email });
  if (existingUser) {
    throw httpError(409, "An account with this email already exists");
  }

  const existingEmployee = await usersCollection().findOne({ employeeId });
  if (existingEmployee) {
    throw httpError(409, "An account with this employeeId already exists");
  }

  const existingPhone = await usersCollection().findOne({ role: "OPERATOR", phone });
  if (existingPhone) {
    throw httpError(409, "An operator with this phone number already exists");
  }

  const auth = getAuth();
  const created = await auth.api.signUpEmail({
    body: {
      name,
      email,
      password,
    },
  });

  const now = new Date();
  await usersCollection().updateOne(
    { _id: new ObjectId(created.user.id) },
    {
      $set: {
        role,
        phone,
        employeeId,
        branchId,
        status: "ACTIVE",
        updatedAt: now,
      },
    }
  );

  const user = await usersCollection().findOne({ _id: new ObjectId(created.user.id) });
  if (!user) {
    throw httpError(500, "Staff account was created but could not be loaded");
  }

  // The staff member was not meant to be signed in during creation; discard
  // the session created by the server-side sign-up call.
  await sessionsCollection().deleteMany({
    userId: { $in: [new ObjectId(created.user.id), created.user.id] },
  });

  return toSafeUser(user);
};

export const buildUserFilter = (
  query: ListUsersQuery
): Record<string, unknown> => {
  const filter: Record<string, unknown> = {};

  if (typeof query.role === "string" && query.role.trim().length > 0) {
    const role = query.role.trim();
    if (role !== "CUSTOMER" && role !== "OPERATOR" && role !== "ADMIN") {
      throw httpError(400, "role filter must be CUSTOMER, OPERATOR, or ADMIN");
    }
    filter.role = role;
  }

  if (typeof query.status === "string" && query.status.trim().length > 0) {
    const status = query.status.trim();
    if (status !== "ACTIVE" && status !== "SUSPENDED") {
      throw httpError(400, "status filter must be ACTIVE or SUSPENDED");
    }
    filter.status = status;
  }

  if (typeof query.search === "string" && query.search.trim().length > 0) {
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = { $regex: escaped, $options: "i" };
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }, { employeeId: regex }];
  }

  return filter;
};

export const listUsers = async (query: ListUsersQuery): Promise<PaginatedUsers> => {
  const filter = buildUserFilter(query);

  const page = parsePositiveInt(query.page, 1, "page");
  const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
  const skip = (page - 1) * limit;

  const [total, docs] = await Promise.all([
    usersCollection().countDocuments(filter),
    usersCollection()
      .find(filter, {
        projection: {
          _id: 1,
          name: 1,
          email: 1,
          role: 1,
          phone: 1,
          employeeId: 1,
          branchId: 1,
          status: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
  ]);

  return {
    users: docs.map(toSafeUser),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const EXPORT_BATCH_SIZE = 500;

const loadBranchLabels = async (ids: string[]): Promise<Map<string, string>> => {
  const unique = Array.from(new Set(ids.filter((id) => ObjectId.isValid(id))));
  if (unique.length === 0) return new Map();

  const docs = await Branch.find({ _id: { $in: unique } })
    .select("name branchCode")
    .lean();

  return new Map(
    docs.map((branch) => [
      String(branch._id),
      `${branch.name} (${branch.branchCode})`,
    ])
  );
};

async function* buildUserCsvBatches(
  filter: Record<string, unknown>
): AsyncGenerator<readonly (readonly unknown[])[]> {
  let lastId: unknown = null;

  for (;;) {
    const query = lastId ? { ...filter, _id: { $lt: lastId } } : filter;
    const docs = await usersCollection()
      .find(query, {
        projection: {
          _id: 1,
          name: 1,
          email: 1,
          role: 1,
          phone: 1,
          employeeId: 1,
          branchId: 1,
          status: 1,
          createdAt: 1,
        },
      })
      .sort({ _id: -1 })
      .limit(EXPORT_BATCH_SIZE)
      .toArray();

    if (docs.length === 0) return;

    lastId = docs[docs.length - 1]._id;

    const branchMap = await loadBranchLabels(
      docs.map((user) => String(user.branchId ?? ""))
    );

    yield docs.map((user) => {
      const branchId = user.branchId ? String(user.branchId) : "";

      return toUserCsvRow({
        name: String(user.name ?? ""),
        email: String(user.email ?? ""),
        role: String(user.role ?? "CUSTOMER"),
        status: String(user.status ?? "ACTIVE"),
        phone: user.phone ? String(user.phone) : "",
        employeeId: user.employeeId ? String(user.employeeId) : "",
        branch: branchId ? (branchMap.get(branchId) ?? branchId) : "",
        createdAt: (user.createdAt as Date | undefined) ?? null,
      });
    });

    if (docs.length < EXPORT_BATCH_SIZE) return;
  }
}

export const prepareUsersExport = async (
  query: ListUsersQuery
): Promise<CsvExportPlan> => ({
  headers: USER_CSV_HEADERS,
  batches: buildUserCsvBatches(buildUserFilter(query)),
});

export const reassignOperatorBranch = async (
  targetId: string,
  branchIdInput: unknown
): Promise<AuthUser> => {
  if (!ObjectId.isValid(targetId)) {
    throw httpError(400, "Invalid user id");
  }

  const branchIdValue = requireText(branchIdInput, "branchId");
  if (!ObjectId.isValid(branchIdValue)) {
    throw httpError(400, "branchId must reference an active branch");
  }

  const target = await usersCollection().findOne({ _id: new ObjectId(targetId) });
  if (!target) {
    throw httpError(404, "User not found");
  }

  if (target.role !== "OPERATOR") {
    throw httpError(400, "Only OPERATOR accounts can be assigned to a branch");
  }

  const branch = await Branch.findById(branchIdValue);
  if (!branch || !branch.isActive) {
    throw httpError(400, "branchId must reference an active branch");
  }

  const nextBranchId = branch._id.toString();
  const currentBranchId = typeof target.branchId === "string" ? target.branchId : null;

  if (currentBranchId === nextBranchId) {
    return toSafeUser(target);
  }

  await usersCollection().updateOne(
    { _id: new ObjectId(targetId) },
    { $set: { branchId: nextBranchId, updatedAt: new Date() } }
  );

  // Better Auth stores session.userId as an ObjectId in MongoDB; match both
  // ObjectId and string defensively so all active sessions are invalidated.
  await sessionsCollection().deleteMany({
    userId: { $in: [new ObjectId(targetId), targetId] },
  });

  const updated = await usersCollection().findOne({ _id: new ObjectId(targetId) });
  if (!updated) {
    throw httpError(500, "User could not be loaded after the update");
  }

  return toSafeUser(updated);
};

export const setUserStatus = async (
  actorId: string,
  targetId: string,
  status: unknown
): Promise<AuthUser> => {
  if (status !== "ACTIVE" && status !== "SUSPENDED") {
    throw httpError(400, "status must be ACTIVE or SUSPENDED");
  }

  if (!ObjectId.isValid(targetId)) {
    throw httpError(400, "Invalid user id");
  }

  if (actorId === targetId && status === "SUSPENDED") {
    throw httpError(400, "You cannot suspend your own account");
  }

  const target = await usersCollection().findOne({ _id: new ObjectId(targetId) });
  if (!target) {
    throw httpError(404, "User not found");
  }

  if (target.role === "ADMIN" && status === "SUSPENDED") {
    const activeAdmins = await usersCollection().countDocuments({
      role: "ADMIN",
      status: "ACTIVE",
    });

    if (activeAdmins <= 1) {
      throw httpError(400, "The last active ADMIN account cannot be suspended");
    }
  }

  await usersCollection().updateOne(
    { _id: new ObjectId(targetId) },
    { $set: { status, updatedAt: new Date() } }
  );

  if (status === "SUSPENDED") {
    // Force the user out of any existing sessions immediately.
    await sessionsCollection().deleteMany({ userId: new ObjectId(targetId) });
  }

  const updated = await usersCollection().findOne({ _id: new ObjectId(targetId) });
  if (!updated) {
    throw httpError(500, "User could not be loaded after the update");
  }

  return toSafeUser(updated);
};
