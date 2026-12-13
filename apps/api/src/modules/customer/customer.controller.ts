import type { NextFunction, Request, Response } from "express";
import { commitAudit, userProfileUpdatedEvent } from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import { updateCustomerProfile } from "./customer.service.js";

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
  updateMyProfile,
};
