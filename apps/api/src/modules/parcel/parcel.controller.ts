import type { NextFunction, Request, Response } from "express";
import {
  commitAudit,
  parcelCancelledEvent,
  parcelResolvedEvent,
  parcelStatusChangedEvent,
} from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import { ParcelService } from "./parcel.service.js";

const createBooking = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.createBooking(user.id, req.body);
    res.status(201).json({ success: true, message: "Parcel booked successfully", data: result });
  } catch (error) { next(error); }
};

const quotePrice = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await ParcelService.quotePrice(req.body);
    res.status(200).json({ success: true, message: "Delivery charge calculated", data: result });
  } catch (error) { next(error); }
};

const listMine = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.listMyParcels(user.id, req.query);
    res.status(200).json({ success: true, message: "Parcels retrieved successfully", data: result });
  } catch (error) { next(error); }
};

const getMine = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.getMyParcel(user.id, String(req.params.id));
    res.status(200).json({ success: true, message: "Parcel retrieved successfully", data: result });
  } catch (error) { next(error); }
};

const updateMine = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.updateMyParcel(user.id, String(req.params.id), req.body);
    res.status(200).json({ success: true, message: "Parcel updated successfully", data: result });
  } catch (error) { next(error); }
};

const cancelMine = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.cancelMyParcel(user.id, String(req.params.id));
    await commitAudit(req, user, parcelCancelledEvent(result, "CUSTOMER"));
    res.status(200).json({ success: true, message: "Parcel cancelled successfully", data: result });
  } catch (error) { next(error); }
};

const listForOperator = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.listOperatorParcels(user, {
      status: req.query.status,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, message: "Parcels retrieved successfully", data: result });
  } catch (error) { next(error); }
};

const getForOperator = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.getOperatorParcel(user, String(req.params.id));
    res.status(200).json({ success: true, message: "Parcel retrieved successfully", data: result });
  } catch (error) { next(error); }
};

const receiveOrigin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.receiveAtOrigin(user, String(req.params.id));
    await commitAudit(req, user, parcelStatusChangedEvent("PARCEL_RECEIVED_AT_ORIGIN", result));
    res.status(200).json({ success: true, message: "Parcel received at origin", data: result });
  } catch (error) { next(error); }
};
const dispatch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.dispatchParcel(user, String(req.params.id));
    await commitAudit(req, user, parcelStatusChangedEvent("PARCEL_DISPATCHED", result));
    res.status(200).json({ success: true, message: "Parcel dispatched", data: result });
  } catch (error) { next(error); }
};
const receiveDestination = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.receiveAtDestination(user, String(req.params.id));
    await commitAudit(req, user, parcelStatusChangedEvent("PARCEL_RECEIVED_AT_DESTINATION", result));
    res.status(200).json({ success: true, message: "Parcel received at destination", data: result });
  } catch (error) { next(error); }
};
const outForDelivery = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.markOutForDelivery(user, String(req.params.id));
    await commitAudit(req, user, parcelStatusChangedEvent("PARCEL_OUT_FOR_DELIVERY", result));
    res.status(200).json({ success: true, message: "Parcel marked out for delivery", data: result });
  } catch (error) { next(error); }
};
const deliver = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.markDelivered(user, String(req.params.id), req.body);
    await commitAudit(
      req,
      user,
      parcelStatusChangedEvent("PARCEL_DELIVERED", result, {
        codCollectedAmount: result.codCollectedAmount ?? null,
      })
    );
    res.status(200).json({ success: true, message: "Parcel delivered", data: result });
  } catch (error) { next(error); }
};
const failDelivery = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = res.locals.user as AuthUser;
    const result = await ParcelService.markDeliveryFailed(user, String(req.params.id), req.body);
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    await commitAudit(
      req,
      user,
      parcelStatusChangedEvent("PARCEL_DELIVERY_FAILED", result, {
        reason: reason || "Delivery attempt failed",
        deliveryAttemptCount: result.deliveryAttemptCount ?? null,
      })
    );
    res.status(200).json({ success: true, message: "Delivery failure recorded", data: result });
  } catch (error) { next(error); }
};

const publicTrack = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const trackingId = String(req.params.trackingId ?? req.query.trackingId ?? "");
    const result = await ParcelService.getPublicTracking(trackingId);
    res.status(200).json({ success: true, message: "Tracking retrieved successfully", data: result });
  } catch (error) { next(error); }
};

const adminListProblems = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Problem parcels retrieved", data: await ParcelService.listAdminProblemParcels(req.query) }); }
  catch (error) { next(error); }
};
const adminGetDetail = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel retrieved", data: await ParcelService.getAdminParcelDetail(String(req.params.id)) }); }
  catch (error) { next(error); }
};
const adminGetDetailView = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await ParcelService.getAdminParcelDetailView(String(req.params.id));
    res.status(200).json({ success: true, message: "Parcel detail retrieved", data: result });
  } catch (error) { next(error); }
};
const adminResolve = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const admin = res.locals.user as AuthUser;
    const result = await ParcelService.adminResolveFailedParcel(
      admin,
      String(req.params.id),
      req.body
    );
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const resolution = typeof body.action === "string" ? body.action : "RESOLVED";
    const reason = typeof body.note === "string" ? body.note.trim() : "";
    await commitAudit(
      req,
      admin,
      parcelResolvedEvent(result, resolution, reason || "No note provided")
    );
    res.status(200).json({ success: true, message: "Parcel resolved", data: result });
  } catch (error) { next(error); }
};

export const ParcelController = {
  createBooking, quotePrice, listMine, getMine, updateMine, cancelMine,
  listForOperator, getForOperator, receiveOrigin, dispatch, receiveDestination, outForDelivery, deliver, failDelivery,
  publicTrack, adminListProblems, adminGetDetail, adminGetDetailView, adminResolve,
};
