import type { NextFunction, Request, Response } from "express";
import env from "../../config/env.js";
import {
  commitAudit,
  paymentCompletedEvent,
  paymentFailedEvent,
  systemAuditActor,
  type PaymentAuditDetails,
} from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import { PaymentService } from "./payment.service.js";

const getClientOrigin = (): string => env.CLIENT_ORIGINS[0] || "http://localhost:3000";

const paymentAuditDetails = (result: unknown): PaymentAuditDetails | null => {
  if (!result || typeof result !== "object") return null;
  const value = result as Record<string, unknown>;
  const paymentId = typeof value.paymentId === "string" ? value.paymentId : "";
  if (!paymentId) return null;

  return {
    paymentId,
    transactionId:
      typeof value.transactionId === "string"
        ? value.transactionId
        : typeof value.tranId === "string"
          ? value.tranId
          : null,
    parcelId: typeof value.parcelId === "string" ? value.parcelId : null,
    trackingId: typeof value.trackingId === "string" ? value.trackingId : null,
    amount: typeof value.amount === "number" ? value.amount : null,
    currency: typeof value.currency === "string" ? value.currency : null,
    paymentMethod:
      typeof value.paymentMethod === "string" ? value.paymentMethod : null,
    status: typeof value.outcome === "string" ? value.outcome : null,
    reason: typeof value.reason === "string" ? value.reason : null,
  };
};

const auditPaymentCompleted = async (
  req: Request,
  result: unknown
): Promise<void> => {
  const details = paymentAuditDetails(result);
  if (!details) return;
  await commitAudit(req, null, {
    ...paymentCompletedEvent(details),
    actor: systemAuditActor("SSLCommerz callback"),
  });
};

const auditPaymentFailure = async (
  req: Request,
  result: unknown
): Promise<void> => {
  const details = paymentAuditDetails(result);
  if (
    !details ||
    (details.status !== "FAILED" &&
      details.status !== "CANCELLED" &&
      details.status !== "EXPIRED")
  ) {
    return;
  }
  await commitAudit(req, null, {
    ...paymentFailedEvent(details, details.status),
    actor: systemAuditActor("SSLCommerz callback"),
  });
};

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
    if (result.outcome === "PAID") {
      await auditPaymentCompleted(req, result);
    }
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
    await auditPaymentFailure(req, result);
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
    await auditPaymentFailure(req, result);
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
      await auditPaymentFailure(req, result);
      res.status(200).json({ success: true, message: "IPN processed", data: result });
      return;
    }

    if (rawStatus === "CANCELLED") {
      const result = await PaymentService.handleFailureOrCancelCallback("CANCELLED", payload);
      await auditPaymentFailure(req, result);
      res.status(200).json({ success: true, message: "IPN processed", data: result });
      return;
    }

    const result = await PaymentService.verifyAndCompletePayment(payload);
    if (result.outcome === "PAID") {
      await auditPaymentCompleted(req, result);
    }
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
