import type { NextFunction, Request, Response } from "express";
import { commitAudit, userProfileUpdatedEvent } from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import {
  getCustomerDashboard,
  updateCustomerProfile,
} from "./customer.service.js";

const getDashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = res.locals.user as AuthUser;
    const data = await getCustomerDashboard(actor.id);
    res.status(200).json({
      success: true,
      message: "Customer dashboard retrieved successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateMyProfile = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actor = res.locals.user as AuthUser;
    const { user, changedFields } = await updateCustomerProfile(
      actor.id,
      req.body
    );

    if (changedFields.length > 0) {
      await commitAudit(
        req,
        actor,
        userProfileUpdatedEvent(user, changedFields)
      );
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

export const CustomerController = {
  getDashboard,
  updateMyProfile,
};
