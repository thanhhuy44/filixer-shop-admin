import { describe, expect, it } from "vitest";

import type { TaxRateEvaluationItem } from "@/orpc/router/tax.ts";
import { computeTaxBreakdown } from "@/orpc/router/tax.ts";

describe("Tax rate calculation engine (pure helper)", () => {
  const sampleTaxRates: TaxRateEvaluationItem[] = [
    {
      id: "tax-vat-8-inc",
      name: "VAT 8% (Inclusive)",
      rate: 0.08,
      country: "VN",
      province: null,
      isCompound: false,
      isInclusive: true,
      isActive: true,
    },
    {
      id: "tax-vat-10-inc",
      name: "VAT 10% (Inclusive)",
      rate: 0.1,
      country: "VN",
      province: null,
      isCompound: false,
      isInclusive: true,
      isActive: true,
    },
    {
      id: "tax-vat-8-exc",
      name: "VAT 8% (Exclusive)",
      rate: 0.08,
      country: "VN",
      province: null,
      isCompound: false,
      isInclusive: false,
      isActive: true,
    },
    {
      id: "tax-hanoi-exc",
      name: "Hanoi Surcharge 2%",
      rate: 0.02,
      country: "VN",
      province: "Hà Nội",
      isCompound: false,
      isInclusive: false,
      isActive: true,
    },
    {
      id: "tax-inactive",
      name: "Old Inactive Tax",
      rate: 0.15,
      country: "VN",
      province: null,
      isCompound: false,
      isInclusive: false,
      isActive: false,
    },
  ];

  it("calculates tax-inclusive VAT portion correctly (tax = price - price / (1 + rate))", () => {
    // 108,000 VND with 8% inclusive tax portion: 108000 - 108000 / 1.08 = 8,000 VND
    const res = computeTaxBreakdown(
      [sampleTaxRates[0]], // 8% inclusive
      {
        country: "VN",
        taxableAmount: 108000,
      },
    );

    expect(res.totalTax).toBe(8000);
    expect(res.appliedRates.length).toBe(1);
    expect(res.appliedRates[0].amount).toBe(8000);
    expect(res.appliedRates[0].isInclusive).toBe(true);
  });

  it("calculates 10% tax-inclusive VAT portion with standard 2 decimal places rounding", () => {
    // 800,000 VND with 10% inclusive tax portion: 800000 - 800000 / 1.1 = 72,727.27
    const res = computeTaxBreakdown(
      [sampleTaxRates[1]], // 10% inclusive
      {
        country: "VN",
        taxableAmount: 800000,
      },
    );

    expect(res.totalTax).toBe(72727.27);
    expect(res.appliedRates[0].amount).toBe(72727.27);
  });

  it("calculates tax-exclusive VAT correctly (tax = price * rate)", () => {
    // 100,000 VND with 8% exclusive: 100000 * 0.08 = 8,000 VND
    const res = computeTaxBreakdown(
      [sampleTaxRates[2]], // 8% exclusive
      {
        country: "VN",
        taxableAmount: 100000,
      },
    );

    expect(res.totalTax).toBe(8000);
    expect(res.appliedRates[0].amount).toBe(8000);
    expect(res.appliedRates[0].isInclusive).toBe(false);
  });

  it("prioritizes province-specific tax rates when province is provided", () => {
    const res = computeTaxBreakdown(
      [sampleTaxRates[2], sampleTaxRates[3]], // 8% nationwide exc, 2% Hanoi exc
      {
        country: "VN",
        province: "Hà Nội",
        taxableAmount: 100000,
      },
    );

    // Hanoi specific rate matches
    expect(res.appliedRates.length).toBe(1);
    expect(res.appliedRates[0].id).toBe("tax-hanoi-exc");
    expect(res.totalTax).toBe(2000);
  });

  it("ignores inactive tax rates", () => {
    const res = computeTaxBreakdown(
      [sampleTaxRates[4]], // inactive 15%
      {
        country: "VN",
        taxableAmount: 100000,
      },
    );

    expect(res.totalTax).toBe(0);
    expect(res.appliedRates.length).toBe(0);
  });
});
