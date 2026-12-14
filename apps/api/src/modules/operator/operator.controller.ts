import type { NextFunction, Request, Response } from "express";
import type { AuthUser } from "../user/user.types.js";
import { OperatorService } from "./operator.service.js";

const getDashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = res.locals.user as AuthUser;
    const dashboard = await OperatorService.getOperatorDashboard(user);
    res.status(200).json({
      success: true,
      message: "Operator dashboard retrieved successfully",
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
};

export const OperatorController = { getDashboard };
