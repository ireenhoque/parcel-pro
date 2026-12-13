import type { NextFunction, Request, Response } from "express";
import { listAuditLogs } from "./audit.service.js";

const list = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const result = await listAuditLogs(req.query);
    res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const AuditController = {
  list,
};
