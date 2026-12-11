import type { NextFunction, Request, Response } from "express";
import { AdminService } from "./admin.service.js";

const getStats = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const stats = await AdminService.getDashboardStats();
    res.status(200).json({
      success: true,
      message: "Admin dashboard statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};

const listParcels = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await AdminService.listAdminParcels(req.query);
    res.status(200).json({
      success: true,
      message: "Admin parcels retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const listPayments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await AdminService.listAdminPayments(req.query);
    res.status(200).json({
      success: true,
      message: "Admin payments retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const AdminController = {
  getStats,
  listParcels,
  listPayments,
};
