import type { NextFunction, Request, Response } from "express";
import type { AuthUser } from "./user.types.js";
import {
  createStaffUser,
  listUsers as listAllUsers,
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
    const user = await createStaffUser(req.body);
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

const reassignBranch = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const user = await reassignOperatorBranch(id, req.body?.branchId);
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
  createStaff,
  updateStatus,
  reassignBranch,
};
