import { PricingConfig } from "./pricing.model.js";
import { DEFAULT_PRICING, type PricingConfigValues } from "./pricing.types.js";

export const PricingService = {
  async getActiveConfig(): Promise<PricingConfigValues> {
    const config = await PricingConfig.findOne({ isActive: true }).sort({ updatedAt: -1 }).lean();
    return (config as PricingConfigValues | null) ?? DEFAULT_PRICING;
  },

  calculateDeliveryCharge(args: {
    originDistrict: string;
    destinationDistrict: string;
    weightKg: number;
    config: PricingConfigValues;
  }): number {
    const { originDistrict, destinationDistrict, weightKg, config } = args;
    const isDhakaToDhaka =
      originDistrict.trim().toLowerCase() === "dhaka" &&
      destinationDistrict.trim().toLowerCase() === "dhaka";
    const baseCharge = isDhakaToDhaka
      ? config.dhakaSameCityBaseCharge
      : config.outsideDhakaBaseCharge;
    const extraKg = Math.ceil(Math.max(weightKg - config.baseWeightKg, 0));
    return baseCharge + extraKg * config.extraPerKgOrPartial;
  },
};
