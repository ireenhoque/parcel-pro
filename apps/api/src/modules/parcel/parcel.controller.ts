import type { NextFunction, Request, Response } from "express";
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
  try { res.status(200).json({ success: true, message: "Parcel received at origin", data: await ParcelService.receiveAtOrigin(res.locals.user as AuthUser, String(req.params.id)) }); }
  catch (error) { next(error); }
};
const dispatch = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel dispatched", data: await ParcelService.dispatchParcel(res.locals.user as AuthUser, String(req.params.id)) }); }
  catch (error) { next(error); }
};
const receiveDestination = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel received at destination", data: await ParcelService.receiveAtDestination(res.locals.user as AuthUser, String(req.params.id)) }); }
  catch (error) { next(error); }
};
const outForDelivery = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel marked out for delivery", data: await ParcelService.markOutForDelivery(res.locals.user as AuthUser, String(req.params.id)) }); }
  catch (error) { next(error); }
};
const deliver = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel delivered", data: await ParcelService.markDelivered(res.locals.user as AuthUser, String(req.params.id), req.body) }); }
  catch (error) { next(error); }
};
const failDelivery = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Delivery failure recorded", data: await ParcelService.markDeliveryFailed(res.locals.user as AuthUser, String(req.params.id), req.body) }); }
  catch (error) { next(error); }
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
const adminResolve = async (req: Request, res: Response, next: NextFunction) => {
  try { res.status(200).json({ success: true, message: "Parcel resolved", data: await ParcelService.adminResolveFailedParcel(res.locals.user as AuthUser, String(req.params.id), req.body) }); }
  catch (error) { next(error); }
};

export const ParcelController = {
  createBooking, quotePrice, listMine, getMine, updateMine, cancelMine,
  listForOperator, getForOperator, receiveOrigin, dispatch, receiveDestination, outForDelivery, deliver, failDelivery,
  publicTrack, adminListProblems, adminGetDetail, adminResolve,
};
