import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  CreateShippingRateInputSchema,
  CreateShippingZoneInputSchema,
} from "@/orpc/schema/shipping.ts";
import { CreateTaxRateInputSchema } from "@/orpc/schema/tax.ts";

describe("Shipping & Tax Input Validation Schemas", () => {
  describe("CreateShippingZoneInputSchema", () => {
    it("accepts valid zone with 2-character country codes", () => {
      const valid = CreateShippingZoneInputSchema.safeParse({
        name: "Toàn quốc",
        countries: ["VN"],
      });
      expect(valid.success).toBe(true);
    });

    it("rejects empty zone name", () => {
      const invalid = CreateShippingZoneInputSchema.safeParse({
        name: "   ",
        countries: ["VN"],
      });
      expect(invalid.success).toBe(false);
    });

    it("rejects empty country array", () => {
      const invalid = CreateShippingZoneInputSchema.safeParse({
        name: "Toàn quốc",
        countries: [],
      });
      expect(invalid.success).toBe(false);
    });

    it("rejects invalid country code length", () => {
      const invalid = CreateShippingZoneInputSchema.safeParse({
        name: "Quốc tế",
        countries: ["VNM"],
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe("CreateShippingRateInputSchema", () => {
    const validZoneId = randomUUID();

    it("accepts valid flat rate without min/max thresholds", () => {
      const valid = CreateShippingRateInputSchema.safeParse({
        zoneId: validZoneId,
        name: "Đồng giá",
        type: "flat",
        price: 30000,
        minValue: null,
        maxValue: null,
      });
      expect(valid.success).toBe(true);
    });

    it("rejects flat rate with min or max thresholds", () => {
      const invalid = CreateShippingRateInputSchema.safeParse({
        zoneId: validZoneId,
        name: "Đồng giá lỗi",
        type: "flat",
        price: 30000,
        minValue: 100000,
      });
      expect(invalid.success).toBe(false);
    });

    it("accepts valid price-based rate with min < max", () => {
      const valid = CreateShippingRateInputSchema.safeParse({
        zoneId: validZoneId,
        name: "Bậc 1",
        type: "price_based",
        price: 30000,
        minValue: 0,
        maxValue: 500000,
      });
      expect(valid.success).toBe(true);
    });

    it("rejects inverted interval where minValue > maxValue", () => {
      const invalid = CreateShippingRateInputSchema.safeParse({
        zoneId: validZoneId,
        name: "Bậc ngược",
        type: "price_based",
        price: 30000,
        minValue: 500000,
        maxValue: 200000,
      });
      expect(invalid.success).toBe(false);
    });

    it("rejects negative rate price", () => {
      const invalid = CreateShippingRateInputSchema.safeParse({
        zoneId: validZoneId,
        name: "Phí âm",
        type: "flat",
        price: -10000,
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe("CreateTaxRateInputSchema", () => {
    it("accepts valid rate between 0 and 1.0000", () => {
      const valid = CreateTaxRateInputSchema.safeParse({
        name: "VAT 10%",
        rate: 0.1,
        country: "VN",
        isInclusive: true,
      });
      expect(valid.success).toBe(true);
    });

    it("rejects negative tax rate", () => {
      const invalid = CreateTaxRateInputSchema.safeParse({
        name: "Thuế âm",
        rate: -0.05,
        country: "VN",
      });
      expect(invalid.success).toBe(false);
    });

    it("rejects tax rate exceeding 1.0000 (100%)", () => {
      const invalid = CreateTaxRateInputSchema.safeParse({
        name: "Thuế quá 100%",
        rate: 1.05,
        country: "VN",
      });
      expect(invalid.success).toBe(false);
    });
  });
});
