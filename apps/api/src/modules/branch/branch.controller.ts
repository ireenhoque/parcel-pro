import { NextFunction, Request, Response } from "express";
import {
  branchCreatedEvent,
  branchStatusChangedEvent,
  branchUpdatedEvent,
  commitAudit,
} from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import { BranchService } from "./branch.service.js";

const getAllBranches = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await BranchService.getAllBranches();
    res.status(200).json({
      success: true,
      message: "Branches retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getAllBranchesAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await BranchService.getAllBranchesForAdmin(req.query);
    res.status(200).json({
      success: true,
      message: "Branches retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const createBranch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = res.locals.user as AuthUser;
    const result = await BranchService.createBranch(req.body);
    await commitAudit(req, actor, branchCreatedEvent(result));
    res.status(201).json({
      success: true,
      message: "Branch created successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getBranchById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params as { id: string };
    const result = await BranchService.getBranchById(id);
    res.status(200).json({
      success: true,
      message: "Branch retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getBranchByIdAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params as { id: string };
    const result = await BranchService.getBranchByIdForAdmin(id);
    res.status(200).json({
      success: true,
      message: "Branch retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const BRANCH_FIELDS = new Set([
  "branchCode",
  "name",
  "address",
  "district",
  "area",
  "phone",
  "isActive",
]);

const updateBranch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = res.locals.user as AuthUser;
    const { id } = req.params as { id: string };
    const result = await BranchService.updateBranch(id, req.body);
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const changedFields = Object.keys(body).filter((field) =>
      BRANCH_FIELDS.has(field)
    );
    await commitAudit(
      req,
      actor,
      branchUpdatedEvent(result, changedFields)
    );
    res.status(200).json({
      success: true,
      message: "Branch updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const updateBranchStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = res.locals.user as AuthUser;
    const { id } = req.params as { id: string };
    const result = await BranchService.setBranchStatus(id, req.body?.isActive);
    await commitAudit(req, actor, branchStatusChangedEvent(result));
    res.status(200).json({
      success: true,
      message: "Branch status updated successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getMyBranch = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await BranchService.getAssignedBranch(user.branchId);
    res.status(200).json({
      success: true,
      message: "Assigned branch retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const BranchController = {
  getAllBranches,
  getAllBranchesAdmin,
  createBranch,
  getBranchById,
  getBranchByIdAdmin,
  updateBranch,
  updateBranchStatus,
  getMyBranch,
};
