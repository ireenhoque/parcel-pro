import { PricingConfig } from "./pricing.model.js";
import { DEFAULT_PRICING, type PricingConfigValues } from "./pricing.types.js";

type HttpError = Error & { statusCode: number };

const httpError = (statusCode: number, message: string): HttpError => {
  const error = new Error(message) as HttpError;
  error.statusCode = statusCode;
  return error;
};

const toConfigValues = (config: PricingConfigValues): PricingConfigValues => ({
  name: config.name,
  isActive: config.isActive,
  dhakaSameCityBaseCharge: config.dhakaSameCityBaseCharge,
  outsideDhakaBaseCharge: config.outsideDhakaBaseCharge,
  baseWeightKg: config.baseWeightKg,
  extraPerKgOrPartial: config.extraPerKgOrPartial,
  maxWeightKg: config.maxWeightKg,
  currency: config.currency,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const hasOwn = (value: Record<string, unknown>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(value, key);

const requireText = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw httpError(400, `${field} is required`);
  }

  return value.trim();
};

const parseInteger = (value: unknown, field: string, min: number): number => {
  if (typeof value !== "number" && typeof value !== "string") {
    throw httpError(400, `${field} must be a number`);
  }

  const raw = typeof value === "string" ? value.trim() : value;
  if (raw === "") {
    throw httpError(400, `${field} is required`);
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < min) {
    throw httpError(400, `${field} must be an integer greater than or equal to ${min}`);
  }

  return parsed;
};

const getActiveConfig = async (): Promise<PricingConfigValues> => {
  const config = await PricingConfig.findOne({ isActive: true })
    .sort({ updatedAt: -1 })
    .lean();

  return config ? toConfigValues(config as PricingConfigValues) : { ...DEFAULT_PRICING };
};

const calculateDeliveryCharge = (args: {
  originDistrict: string;
  destinationDistrict: string;
  weightKg: number;
  config: PricingConfigValues;
}): number => {
  const { originDistrict, destinationDistrict, weightKg, config } = args;
  const isDhakaToDhaka =
    originDistrict.trim().toLowerCase() === "dhaka" &&
    destinationDistrict.trim().toLowerCase() === "dhaka";
  const baseCharge = isDhakaToDhaka
    ? config.dhakaSameCityBaseCharge
    : config.outsideDhakaBaseCharge;
  const extraKg = Math.ceil(Math.max(weightKg - config.baseWeightKg, 0));
  return baseCharge + extraKg * config.extraPerKgOrPartial;
};

const updateActiveConfig = async (payload: unknown): Promise<PricingConfigValues> => {
  if (!isRecord(payload)) {
    throw httpError(400, "Request body is required");
  }

  const current = await getActiveConfig();
  const next: PricingConfigValues = { ...current };

  if (hasOwn(payload, "name")) {
    next.name = requireText(payload.name, "name");
  }
  if (hasOwn(payload, "dhakaSameCityBaseCharge")) {
    next.dhakaSameCityBaseCharge = parseInteger(
      payload.dhakaSameCityBaseCharge,
      "dhakaSameCityBaseCharge",
      0
    );
  }
  if (hasOwn(payload, "outsideDhakaBaseCharge")) {
    next.outsideDhakaBaseCharge = parseInteger(
      payload.outsideDhakaBaseCharge,
      "outsideDhakaBaseCharge",
      0
    );
  }
  if (hasOwn(payload, "baseWeightKg")) {
    next.baseWeightKg = parseInteger(payload.baseWeightKg, "baseWeightKg", 0);
  }
  if (hasOwn(payload, "extraPerKgOrPartial")) {
    next.extraPerKgOrPartial = parseInteger(
      payload.extraPerKgOrPartial,
      "extraPerKgOrPartial",
      0
    );
  }
  if (hasOwn(payload, "maxWeightKg")) {
    next.maxWeightKg = parseInteger(payload.maxWeightKg, "maxWeightKg", 1);
  }
  if (hasOwn(payload, "currency") && payload.currency !== "BDT") {
    throw httpError(400, "Only BDT pricing is supported");
  }
  if (hasOwn(payload, "isActive") && payload.isActive !== true) {
    throw httpError(400, "Pricing configuration must remain active");
  }
  if (next.baseWeightKg > next.maxWeightKg) {
    throw httpError(400, "baseWeightKg must not exceed maxWeightKg");
  }

  next.currency = "BDT";
  next.isActive = true;

  const saved = await PricingConfig.findOneAndUpdate(
    { isActive: true },
    { $set: next },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      sort: { updatedAt: -1 },
    }
  ).lean();

  if (!saved) {
    throw httpError(500, "Pricing configuration could not be saved");
  }

  return toConfigValues(saved as PricingConfigValues);
};

export const PricingService = {
  getActiveConfig,
  updateActiveConfig,
  calculateDeliveryCharge,
};
