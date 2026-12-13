import type { NextFunction, Request, Response } from "express";
import { sendCsvExport } from "../../lib/csv-response.js";
import {
  commitAudit,
  userBranchReassignedEvent,
  userOperatorCreatedEvent,
  userStatusChangedEvent,
} from "../audit/audit.events.js";
import type { AuthUser } from "./user.types.js";
import {
  createStaffUser,
  listUsers as listAllUsers,
  prepareUsersExport,
  reassignOperatorBranch,
  setUserStatus,
} from "./user.service.js";

const getCurrentUser = (_req: Request, res: Response): void => {
  const user = res.locals.user as AuthUser;
  res.status(200).json({
    success: true,
    message: "Current user retrieved successfully",
    data: user,
  });
};

const createStaff = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = res.locals.user as AuthUser;
    const user = await createStaffUser(req.body);
    await commitAudit(req, actor, userOperatorCreatedEvent(user));
    res.status(201).json({
      success: true,
      message: "Staff account created successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = res.locals.user as AuthUser;
    const { id } = req.params as { id: string };
    const user = await setUserStatus(actor.id, id, req.body?.status);
    await commitAudit(req, actor, userStatusChangedEvent(user));

    res.status(200).json({
      success: true,
      message: "User status updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

const listUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await listAllUsers(req.query);
    res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const exportUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const plan = await prepareUsersExport(req.query);
    await sendCsvExport(res, plan, "users");
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    next(error);
  }
};

const reassignBranch = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = res.locals.user as AuthUser;
    const { id } = req.params as { id: string };
    const user = await reassignOperatorBranch(id, req.body?.branchId);
    await commitAudit(req, actor, userBranchReassignedEvent(user));
    res.status(200).json({
      success: true,
      message: "Operator branch reassigned successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const UserController = {
  getCurrentUser,
  listUsers,
  exportUsers,
  createStaff,
  updateStatus,
  reassignBranch,
};
