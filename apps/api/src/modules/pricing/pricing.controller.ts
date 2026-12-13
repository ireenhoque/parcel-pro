import type { NextFunction, Request, Response } from "express";
import { commitAudit, pricingUpdatedEvent } from "../audit/audit.events.js";
import type { AuthUser } from "../user/user.types.js";
import { PricingService } from "./pricing.service.js";

const getConfig = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const config = await PricingService.getActiveConfig();
    res.status(200).json({
      success: true,
      message: "Pricing configuration retrieved successfully",
      data: config,
    });
  } catch (error) {
    next(error);
  }
};

const PRICING_FIELDS = [
  "name",
  "dhakaSameCityBaseCharge",
  "outsideDhakaBaseCharge",
  "baseWeightKg",
  "extraPerKgOrPartial",
  "maxWeightKg",
  "currency",
  "isActive",
] as const;

const updateConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const actor = res.locals.user as AuthUser;
    const config = await PricingService.updateActiveConfig(req.body);
    const body =
      req.body && typeof req.body === "object"
        ? (req.body as Record<string, unknown>)
        : {};
    const changedFields = PRICING_FIELDS.filter((field) =>
      Object.prototype.hasOwnProperty.call(body, field)
    );
    const changes = Object.fromEntries(
      changedFields.map((field) => [
        field,
        config[field as keyof typeof config],
      ])
    );
    await commitAudit(
      req,
      actor,
      pricingUpdatedEvent(config, changedFields, changes)
    );
    res.status(200).json({
      success: true,
      message: "Pricing configuration updated successfully",
      data: config,
    });
  } catch (error) {
    next(error);
  }
};

export const PricingController = {
  getConfig,
  updateConfig,
};
