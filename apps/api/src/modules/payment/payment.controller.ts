import type { NextFunction, Request, Response } from "express";
import env from "../../config/env.js";
import type { AuthUser } from "../user/user.types.js";
import { PaymentService } from "./payment.service.js";

const getClientOrigin = (): string => env.CLIENT_ORIGINS[0] || "http://localhost:3000";

const mergeCallbackPayload = (req: Request): Record<string, unknown> => ({
  ...(req.query && typeof req.query === "object" ? req.query : {}),
  ...(req.body && typeof req.body === "object" ? req.body : {}),
});

const initiate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await PaymentService.initiatePrepaidPayment(user, req.body);
    res.status(200).json({
      success: true,
      message: "SSLCommerz payment session initiated",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const listMine = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await PaymentService.listMyPayments(user.id, req.query);
    res.status(200).json({
      success: true,
      message: "Payments retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const getByTransaction = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await PaymentService.getMyPaymentByTransaction(
      user.id,
      String(req.params.transactionId ?? "")
    );
    res.status(200).json({
      success: true,
      message: "Payment details retrieved successfully",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

const successCallback = async (req: Request, res: Response): Promise<void> => {
  const payload = mergeCallbackPayload(req);
  const tranId = typeof payload.tran_id === "string" ? payload.tran_id.trim() : "";
  const client = getClientOrigin().replace(/\/+$/, "");

  try {
    const result = await PaymentService.verifyAndCompletePayment(payload);
    const targetPath = result.outcome === "PAID" ? "/payment/success" : "/payment/fail";
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}${targetPath}${qs}`);
  } catch {
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}/payment/fail${qs}`);
  }
};

const failCallback = async (req: Request, res: Response): Promise<void> => {
  const payload = mergeCallbackPayload(req);
  const tranId = typeof payload.tran_id === "string" ? payload.tran_id.trim() : "";
  const client = getClientOrigin().replace(/\/+$/, "");

  try {
    const result = await PaymentService.handleFailureOrCancelCallback("FAILED", payload);
    const targetPath = result.outcome === "PAID" ? "/payment/success" : "/payment/fail";
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}${targetPath}${qs}`);
  } catch {
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}/payment/fail${qs}`);
  }
};

const cancelCallback = async (req: Request, res: Response): Promise<void> => {
  const payload = mergeCallbackPayload(req);
  const tranId = typeof payload.tran_id === "string" ? payload.tran_id.trim() : "";
  const client = getClientOrigin().replace(/\/+$/, "");

  try {
    const result = await PaymentService.handleFailureOrCancelCallback("CANCELLED", payload);
    const targetPath = result.outcome === "PAID" ? "/payment/success" : "/payment/cancel";
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}${targetPath}${qs}`);
  } catch {
    const qs = tranId ? `?tran_id=${encodeURIComponent(tranId)}` : "";
    res.redirect(303, `${client}/payment/cancel${qs}`);
  }
};

const ipnCallback = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const payload = mergeCallbackPayload(req);
    const rawStatus = typeof payload.status === "string" ? payload.status.trim().toUpperCase() : "";

    if (rawStatus === "FAILED") {
      const result = await PaymentService.handleFailureOrCancelCallback("FAILED", payload);
      res.status(200).json({ success: true, message: "IPN processed", data: result });
      return;
    }

    if (rawStatus === "CANCELLED") {
      const result = await PaymentService.handleFailureOrCancelCallback("CANCELLED", payload);
      res.status(200).json({ success: true, message: "IPN processed", data: result });
      return;
    }

    const result = await PaymentService.verifyAndCompletePayment(payload);
    res.status(200).json({ success: true, message: "IPN processed", data: result });
  } catch (error) {
    next(error);
  }
};

export const PaymentController = {
  initiate,
  listMine,
  getByTransaction,
  successCallback,
  failCallback,
  cancelCallback,
  ipnCallback,
};
