import { ObjectId } from "mongodb";
import { IBranch } from "./branch.interface.js";
import { Branch } from "./branch.model.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const requireText = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw httpError(400, `${field} is required`);
  }
  return value.trim();
};

const normalizeCode = (value: string): string => value.trim().toUpperCase();

const parseBranchPayload = (payload: unknown, partial = false): Partial<IBranch> => {
  if (!payload || typeof payload !== "object") {
    throw httpError(400, "Request body is required");
  }

  const body = payload as Record<string, unknown>;
  const data: Partial<IBranch> = {};

  const fields = ["branchCode", "name", "address", "district", "area", "phone"] as const;
  for (const field of fields) {
    if (body[field] === undefined) {
      if (!partial) {
        throw httpError(400, `${field} is required`);
      }
      continue;
    }
    data[field] = requireText(body[field], field);
  }

  if (data.branchCode) {
    data.branchCode = normalizeCode(data.branchCode);
  }

  if (body.isActive !== undefined) {
    if (typeof body.isActive !== "boolean") {
      throw httpError(400, "isActive must be a boolean");
    }
    data.isActive = body.isActive;
  }

  return data;
};

const ensureValidId = (id: string): void => {
  if (!ObjectId.isValid(id)) {
    throw httpError(400, "Invalid branch id");
  }
};

const parsePositiveInt = (value: unknown, fallback: number, field: string): number => {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return parsed;
};

const getAllBranches = async () => {
  return Branch.find({ isActive: true }).sort({ createdAt: -1 });
};

const getAllBranchesForAdmin = async (query: { page?: unknown; limit?: unknown } = {}) => {
  const page = parsePositiveInt(query.page, 1, "page");
  const limit = Math.min(parsePositiveInt(query.limit, 20, "limit"), 100);
  const skip = (page - 1) * limit;

  const [total, branches] = await Promise.all([
    Branch.countDocuments(),
    Branch.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);

  return {
    branches,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

const createBranch = async (payload: unknown) => {
  const data = parseBranchPayload(payload);

  const existingBranch = await Branch.findOne({
    branchCode: data.branchCode,
  });
  if (existingBranch) {
    throw httpError(409, `Branch with code ${data.branchCode} already exists`);
  }

  return Branch.create({
    ...data,
    isActive: data.isActive ?? true,
  });
};

const getBranchById = async (id: string) => {
  ensureValidId(id);
  const branch = await Branch.findOne({ _id: id, isActive: true });
  if (!branch) {
    throw httpError(404, "Branch not found");
  }
  return branch;
};

const getBranchByIdForAdmin = async (id: string) => {
  ensureValidId(id);
  const branch = await Branch.findById(id);
  if (!branch) {
    throw httpError(404, "Branch not found");
  }
  return branch;
};

const updateBranch = async (id: string, payload: unknown) => {
  ensureValidId(id);
  const data = parseBranchPayload(payload, true);

  if (Object.keys(data).length === 0) {
    throw httpError(400, "At least one field is required to update a branch");
  }

  if (data.branchCode) {
    const existingBranch = await Branch.findOne({
      branchCode: data.branchCode,
      _id: { $ne: id },
    });
    if (existingBranch) {
      throw httpError(409, `Branch with code ${data.branchCode} already exists`);
    }
  }

  const branch = await Branch.findByIdAndUpdate(id, data, {
    new: true,
    runValidators: true,
  });

  if (!branch) {
    throw httpError(404, "Branch not found");
  }

  return branch;
};

const setBranchStatus = async (id: string, isActive: unknown) => {
  ensureValidId(id);
  if (typeof isActive !== "boolean") {
    throw httpError(400, "isActive must be a boolean");
  }

  const branch = await Branch.findByIdAndUpdate(
    id,
    { isActive },
    { new: true, runValidators: true }
  );

  if (!branch) {
    throw httpError(404, "Branch not found");
  }

  return branch;
};

const getAssignedBranch = async (branchId: unknown) => {
  if (typeof branchId !== "string" || !branchId.trim()) {
    throw httpError(404, "No branch is assigned to this operator");
  }

  ensureValidId(branchId);
  const branch = await Branch.findById(branchId);
  if (!branch) {
    throw httpError(404, "Assigned branch not found");
  }

  // Operators may view their assigned branch even if inactive, but they cannot modify it.
  return branch;
};

export const BranchService = {
  getAllBranches,
  getAllBranchesForAdmin,
  createBranch,
  getBranchById,
  getBranchByIdForAdmin,
  updateBranch,
  setBranchStatus,
  getAssignedBranch,
};
