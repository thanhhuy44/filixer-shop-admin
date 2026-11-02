import { describe, expect, it } from "vitest";

import type { RateEvaluationItem } from "@/orpc/router/shipping.ts";
import {
  matchShippingRates,
  sortShippingRates,
} from "@/orpc/router/shipping.ts";

describe("Shipping rate calculation engine (pure helper)", () => {
  const sampleRates: RateEvaluationItem[] = [
    {
      id: "rate-flat-1",
      name: "Standard Flat",
      type: "flat",
      price: 30000,
      minValue: null,
      maxValue: null,
    },
    {
      id: "rate-price-tier-1",
      name: "Free shipping over 500k",
      type: "price_based",
      price: 0,
      minValue: 500000,
      maxValue: null,
    },
    {
      id: "rate-price-tier-2",
      name: "Economy under 500k",
      type: "price_based",
      price: 40000,
      minValue: 0,
      maxValue: 499999,
    },
    {
      id: "rate-weight-tier-1",
      name: "Heavy freight > 5kg",
      type: "weight_based",
      price: 80000,
      minValue: 5.0,
      maxValue: null,
    },
  ];

  it("always matches flat rates regardless of cart subtotal or weight", () => {
    const { matchingRates } = matchShippingRates(sampleRates, {
      subtotal: 100000,
      weightKg: 1.5,
    });

    const flat = matchingRates.find((r) => r.id === "rate-flat-1");
    expect(flat).toBeDefined();
    expect(flat?.price).toBe(30000);
  });

  it("correctly matches price-based bracket for subtotal >= 500,000 VND (free shipping)", () => {
    const { matchingRates } = matchShippingRates(sampleRates, {
      subtotal: 800000,
      weightKg: 2.0,
    });

    const freeShipping = matchingRates.find(
      (r) => r.id === "rate-price-tier-1",
    );
    expect(freeShipping).toBeDefined();
    expect(freeShipping?.price).toBe(0);

    const economy = matchingRates.find((r) => r.id === "rate-price-tier-2");
    expect(economy).toBeUndefined();
  });

  it("correctly matches lower price-based tier for subtotal < 500,000 VND", () => {
    const { matchingRates } = matchShippingRates(sampleRates, {
      subtotal: 350000,
      weightKg: 1.0,
    });

    const economy = matchingRates.find((r) => r.id === "rate-price-tier-2");
    expect(economy).toBeDefined();
    expect(economy?.price).toBe(40000);

    const freeShipping = matchingRates.find(
      (r) => r.id === "rate-price-tier-1",
    );
    expect(freeShipping).toBeUndefined();
  });

  it("correctly matches weight-based bracket when weight reaches threshold", () => {
    const { matchingRates } = matchShippingRates(sampleRates, {
      subtotal: 200000,
      weightKg: 6.2,
    });

    const heavy = matchingRates.find((r) => r.id === "rate-weight-tier-1");
    expect(heavy).toBeDefined();
    expect(heavy?.price).toBe(80000);
  });

  it("flags missing weight when hasMissingWeight is true and skips weight-based rates", () => {
    const { matchingRates, missingWeightEncountered } = matchShippingRates(
      sampleRates,
      {
        subtotal: 200000,
        weightKg: 0,
        hasMissingWeight: true,
      },
    );

    expect(missingWeightEncountered).toBe(true);
    // Weight-based rate must not be matched when weight data is missing
    const heavy = matchingRates.find((r) => r.id === "rate-weight-tier-1");
    expect(heavy).toBeUndefined();
  });

  describe("Deterministic rate sorting and tie-breaking (QC criteria)", () => {
    it("1. wide(0–1tr, 50k) + mid(500k–1tr, 30k) + narrow(700k–1tr, 20k), subtotal 800k -> narrow (20k) wins", () => {
      const rates: RateEvaluationItem[] = [
        {
          id: "wide",
          name: "Wide",
          type: "price_based",
          price: 50000,
          minValue: 0,
          maxValue: 1000000,
        },
        {
          id: "mid",
          name: "Mid",
          type: "price_based",
          price: 30000,
          minValue: 500000,
          maxValue: 1000000,
        },
        {
          id: "narrow",
          name: "Narrow",
          type: "price_based",
          price: 20000,
          minValue: 700000,
          maxValue: 1000000,
        },
      ];
      const { matchingRates } = matchShippingRates(rates, { subtotal: 800000 });
      const sorted = sortShippingRates(matchingRates);
      expect(sorted[0]?.id).toBe("narrow");
      expect(sorted[0]?.price).toBe(20000);
    });

    it("2. broad(0–1tr, 30k) + specific(600k–1tr, 30k), subtotal 800k -> price tie breaks on higher min_value", () => {
      const rates: RateEvaluationItem[] = [
        {
          id: "broad",
          name: "Broad",
          type: "price_based",
          price: 30000,
          minValue: 0,
          maxValue: 1000000,
        },
        {
          id: "specific",
          name: "Specific",
          type: "price_based",
          price: 30000,
          minValue: 600000,
          maxValue: 1000000,
        },
      ];
      const { matchingRates } = matchShippingRates(rates, { subtotal: 800000 });
      const sorted = sortShippingRates(matchingRates);
      expect(sorted[0]?.id).toBe("specific");
      expect(sorted[0]?.price).toBe(30000);
    });

    it("3. older(2026-01) + newer(2026-06), same price + min_value -> older created_at wins", () => {
      const rates: RateEvaluationItem[] = [
        {
          id: "a-newer",
          name: "Newer",
          type: "price_based",
          price: 30000,
          minValue: 500000,
          maxValue: 1000000,
          createdAt: new Date("2026-06-01T00:00:00Z"),
        },
        {
          id: "z-older",
          name: "Older",
          type: "price_based",
          price: 30000,
          minValue: 500000,
          maxValue: 1000000,
          createdAt: new Date("2026-01-01T00:00:00Z"),
        },
      ];
      const { matchingRates } = matchShippingRates(rates, { subtotal: 800000 });
      const sorted = sortShippingRates(matchingRates);
      expect(sorted[0]?.id).toBe("z-older");
    });

    it("4. only rate 2tr–3tr, subtotal 800k -> matches 0 rates", () => {
      const rates: RateEvaluationItem[] = [
        {
          id: "high-tier",
          name: "High Tier",
          type: "price_based",
          price: 10000,
          minValue: 2000000,
          maxValue: 3000000,
        },
      ];
      const { matchingRates, missingWeightEncountered } = matchShippingRates(
        rates,
        { subtotal: 800000 },
      );
      expect(matchingRates.length).toBe(0);
      expect(missingWeightEncountered).toBe(false);
    });

    it("5. only weight_based, weightKg undefined -> missingWeightEncountered", () => {
      const rates: RateEvaluationItem[] = [
        {
          id: "wt-1",
          name: "Weight based",
          type: "weight_based",
          price: 30000,
          minValue: 0,
          maxValue: 5,
        },
      ];
      const { matchingRates, missingWeightEncountered } = matchShippingRates(
        rates,
        { subtotal: 800000, weightKg: undefined },
      );
      expect(matchingRates.length).toBe(0);
      expect(missingWeightEncountered).toBe(true);
    });
  });
});
