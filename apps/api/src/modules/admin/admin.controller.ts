import type { NextFunction, Request, Response } from "express";
import { sendCsvExport } from "../../lib/csv-response.js";
import { AdminService } from "./admin.service.js";

const getDashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const dashboard = await AdminService.getDashboardOverview();
    res.status(200).json({
      success: true,
      message: "Admin dashboard retrieved successfully",
      data: dashboard,
    });
  } catch (error) {
    next(error);
  }
};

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

const exportParcels = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const plan = await AdminService.prepareAdminParcelExport(req.query);
    await sendCsvExport(res, plan, "parcels");
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    next(error);
  }
};

const exportPayments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const plan = await AdminService.prepareAdminPaymentExport(req.query);
    await sendCsvExport(res, plan, "payments");
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    next(error);
  }
};

export const AdminController = {
  getDashboard,
  getStats,
  listParcels,
  listPayments,
  exportParcels,
  exportPayments,
};
