import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { PricingService } from "./pricing.service.js";
import { DEFAULT_PRICING, type PricingConfigValues } from "./pricing.types.js";

const config = (overrides: Partial<PricingConfigValues> = {}): PricingConfigValues => ({
  ...DEFAULT_PRICING,
  ...overrides,
});

describe("pricing calculation", () => {
  it("uses the Dhaka same-city base charge at the included weight", () => {
    assert.equal(
      PricingService.calculateDeliveryCharge({
        originDistrict: "Dhaka",
        destinationDistrict: "Dhaka",
        weightKg: 1,
        config: config(),
      }),
      60
    );
  });

  it("charges each started extra kg for Dhaka same-city partial weight", () => {
    assert.equal(
      PricingService.calculateDeliveryCharge({
        originDistrict: "Dhaka",
        destinationDistrict: "Dhaka",
        weightKg: 1.1,
        config: config(),
      }),
      80
    );
  });

  it("uses the outside-Dhaka base charge for non-Dhaka routes", () => {
    assert.equal(
      PricingService.calculateDeliveryCharge({
        originDistrict: "Chattogram",
        destinationDistrict: "Dhaka",
        weightKg: 1,
        config: config(),
      }),
      120
    );
  });

  it("rounds partial extra weight up to the next whole kg", () => {
    assert.equal(
      PricingService.calculateDeliveryCharge({
        originDistrict: "Chattogram",
        destinationDistrict: "Sylhet",
        weightKg: 2.5,
        config: config(),
      }),
      160
    );
  });

  it("uses the active configuration values rather than hard-coded defaults", () => {
    assert.equal(
      PricingService.calculateDeliveryCharge({
        originDistrict: "Dhaka",
        destinationDistrict: "Dhaka",
        weightKg: 3.2,
        config: config({
          dhakaSameCityBaseCharge: 70,
          baseWeightKg: 2,
          extraPerKgOrPartial: 15,
        }),
      }),
      100
    );
  });
});
