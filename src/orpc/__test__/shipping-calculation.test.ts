import { describe, expect, it } from "vitest";

import type { RateEvaluationItem } from "@/orpc/router/shipping.ts";
import { matchShippingRates } from "@/orpc/router/shipping.ts";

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
});
