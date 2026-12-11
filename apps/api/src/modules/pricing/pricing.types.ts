export interface PricingConfigValues {
  name: string;
  isActive: boolean;
  dhakaSameCityBaseCharge: number;
  outsideDhakaBaseCharge: number;
  baseWeightKg: number;
  extraPerKgOrPartial: number;
  maxWeightKg: number;
  currency: "BDT";
}

export const DEFAULT_PRICING: PricingConfigValues = {
  name: "Default Pricing",
  isActive: true,
  dhakaSameCityBaseCharge: 60,
  outsideDhakaBaseCharge: 120,
  baseWeightKg: 1,
  extraPerKgOrPartial: 20,
  maxWeightKg: 30,
  currency: "BDT",
};
