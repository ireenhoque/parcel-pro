import mongoose, { Schema } from "mongoose";
import type { PricingConfigValues } from "./pricing.types.js";

const pricingConfigSchema = new Schema<PricingConfigValues>(
  {
    name: { type: String, required: true, trim: true },
    isActive: { type: Boolean, default: true },
    dhakaSameCityBaseCharge: { type: Number, required: true, min: 0 },
    outsideDhakaBaseCharge: { type: Number, required: true, min: 0 },
    baseWeightKg: { type: Number, required: true, min: 0 },
    extraPerKgOrPartial: { type: Number, required: true, min: 0 },
    maxWeightKg: { type: Number, required: true, min: 1 },
    currency: { type: String, enum: ["BDT"], default: "BDT" },
  },
  { timestamps: true }
);

pricingConfigSchema.index({ isActive: 1 });

export const PricingConfig = mongoose.model<PricingConfigValues>("PricingConfig", pricingConfigSchema);
