import { ORPCError } from "@orpc/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/index.ts";
import { taxRates } from "@/db/schema.ts";
import { requireModule } from "@/orpc/procedure.ts";
import {
  CalculateTaxInputSchema,
  CalculateTaxOutputSchema,
  CreateTaxRateInputSchema,
  TaxRateOutputSchema,
  UpdateTaxRateInputSchema,
} from "@/orpc/schema/tax.ts";

export interface TaxRateEvaluationItem {
  id: string;
  name: string;
  rate: number;
  country: string;
  province: string | null;
  isCompound: boolean;
  isInclusive: boolean;
  isActive: boolean;
}

/**
 * Pure helper to compute tax breakdown based on taxable amount and active tax rates.
 */
export const computeTaxBreakdown = (
  rates: TaxRateEvaluationItem[],
  params: {
    country: string;
    province?: string | null;
    taxableAmount: number;
  },
): {
  totalTax: number;
  appliedRates: Array<{
    id: string;
    name: string;
    rate: number;
    amount: number;
    isInclusive: boolean;
  }>;
} => {
  const { country, province, taxableAmount } = params;
  const countryCode = country.toUpperCase();

  // Filter active rates matching the target country
  const countryRates = rates.filter(
    (r) => r.isActive && r.country.toUpperCase() === countryCode,
  );

  // If province is provided, prioritize province-specific rates if any match; else fallback to nationwide (null province)
  let applicableRates: TaxRateEvaluationItem[] = [];
  if (province && province.trim()) {
    const provinceSpecific = countryRates.filter(
      (r) =>
        r.province != null &&
        r.province.trim().toLowerCase() === province.trim().toLowerCase(),
    );
    if (provinceSpecific.length > 0) {
      applicableRates = provinceSpecific;
    } else {
      applicableRates = countryRates.filter((r) => r.province == null);
    }
  } else {
    applicableRates = countryRates.filter((r) => r.province == null);
  }

  let totalTax = 0;
  const appliedRates: Array<{
    id: string;
    name: string;
    rate: number;
    amount: number;
    isInclusive: boolean;
  }> = [];

  for (const rate of applicableRates) {
    let amount = 0;
    if (rate.isInclusive) {
      // List prices already contain tax: tax = price - price / (1 + rate)
      amount =
        Math.round((taxableAmount - taxableAmount / (1 + rate.rate)) * 100) /
        100;
    } else {
      // Exclusive tax: tax = price * rate
      amount = Math.round(taxableAmount * rate.rate * 100) / 100;
    }

    appliedRates.push({
      id: rate.id,
      name: rate.name,
      rate: rate.rate,
      amount,
      isInclusive: rate.isInclusive,
    });
    totalTax += amount;
  }

  return {
    totalTax: Math.round(totalTax * 100) / 100,
    appliedRates,
  };
};

export const listTaxRates = requireModule("settings")
  .output(z.array(TaxRateOutputSchema))
  .handler(async () => {
    const rates = await db.query.taxRates.findMany({
      orderBy: [asc(taxRates.country), asc(taxRates.name)],
    });

    return rates.map((r) => ({
      id: r.id,
      name: r.name,
      rate: Number(r.rate),
      country: r.country,
      province: r.province,
      isCompound: r.isCompound,
      isInclusive: r.isInclusive,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  });

export const createTaxRate = requireModule("settings")
  .input(CreateTaxRateInputSchema)
  .output(TaxRateOutputSchema)
  .handler(async ({ input }) => {
    const inserted = await db
      .insert(taxRates)
      .values({
        name: input.name,
        rate: input.rate.toFixed(4),
        country: input.country.toUpperCase(),
        province: input.province?.trim() || null,
        isCompound: input.isCompound,
        isInclusive: input.isInclusive,
        isActive: input.isActive,
      })
      .returning();

    const rate = inserted[0];
    return {
      id: rate.id,
      name: rate.name,
      rate: Number(rate.rate),
      country: rate.country,
      province: rate.province,
      isCompound: rate.isCompound,
      isInclusive: rate.isInclusive,
      isActive: rate.isActive,
      createdAt: rate.createdAt.toISOString(),
      updatedAt: rate.updatedAt.toISOString(),
    };
  });

export const updateTaxRate = requireModule("settings")
  .input(UpdateTaxRateInputSchema)
  .output(TaxRateOutputSchema)
  .handler(async ({ input }) => {
    const updates: Partial<typeof taxRates.$inferInsert> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.rate !== undefined) updates.rate = input.rate.toFixed(4);
    if (input.country !== undefined)
      updates.country = input.country.toUpperCase();
    if (input.province !== undefined) {
      updates.province = input.province?.trim() || null;
    }
    if (input.isCompound !== undefined) updates.isCompound = input.isCompound;
    if (input.isInclusive !== undefined)
      updates.isInclusive = input.isInclusive;
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const updated = await db
      .update(taxRates)
      .set(updates)
      .where(eq(taxRates.id, input.id))
      .returning();

    if (updated.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Tax rate not found",
      });
    }

    const record = updated[0];
    return {
      id: record.id,
      name: record.name,
      rate: Number(record.rate),
      country: record.country,
      province: record.province,
      isCompound: record.isCompound,
      isInclusive: record.isInclusive,
      isActive: record.isActive,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  });

export const deleteTaxRate = requireModule("settings")
  .input(z.object({ id: z.string().uuid() }))
  .output(z.object({ success: z.literal(true) }))
  .handler(async ({ input }) => {
    const deleted = await db
      .delete(taxRates)
      .where(eq(taxRates.id, input.id))
      .returning({ id: taxRates.id });

    if (deleted.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Tax rate not found",
      });
    }

    return { success: true };
  });

export const calculateTax = requireModule("settings")
  .input(CalculateTaxInputSchema)
  .output(CalculateTaxOutputSchema)
  .handler(async ({ input }) => {
    const allTaxRates = await db.query.taxRates.findMany({
      where: (table) => eq(table.isActive, true),
    });

    const candidates: TaxRateEvaluationItem[] = allTaxRates.map((r) => ({
      id: r.id,
      name: r.name,
      rate: Number(r.rate),
      country: r.country,
      province: r.province,
      isCompound: r.isCompound,
      isInclusive: r.isInclusive,
      isActive: r.isActive,
    }));

    return computeTaxBreakdown(candidates, {
      country: input.country,
      province: input.province,
      taxableAmount: input.taxableAmount,
    });
  });

export const taxRouter = {
  listRates: listTaxRates,
  createRate: createTaxRate,
  updateRate: updateTaxRate,
  deleteRate: deleteTaxRate,
  calculateTax,
};
