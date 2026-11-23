import { ORPCError } from "@orpc/server";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/index.ts";
import { shippingRates, shippingZones } from "@/db/schema.ts";
import { requireModule } from "@/orpc/procedure.ts";
import {
  CalculateShippingFeeInputSchema,
  CalculateShippingFeeOutputSchema,
  CreateShippingRateInputSchema,
  CreateShippingZoneInputSchema,
  ShippingRateOutputSchema,
  ShippingZoneOutputSchema,
  UpdateShippingRateInputSchema,
  UpdateShippingZoneInputSchema,
} from "@/orpc/schema/shipping.ts";

export interface RateEvaluationItem {
  id: string;
  name: string;
  type: "flat" | "price_based" | "weight_based";
  price: number;
  minValue: number | null;
  maxValue: number | null;
  createdAt?: Date;
}

/**
 * Pure helper to match shipping rates against destination, subtotal, and total weight.
 * Used by both calculateShippingFee procedure and order creation engine.
 */
export const matchShippingRates = (
  rates: RateEvaluationItem[],
  params: {
    subtotal: number;
    weightKg?: number;
    hasMissingWeight?: boolean;
  },
): {
  matchingRates: RateEvaluationItem[];
  missingWeightEncountered: boolean;
} => {
  const { subtotal, weightKg, hasMissingWeight = false } = params;
  const matchingRates: RateEvaluationItem[] = [];
  let missingWeightEncountered = false;

  for (const rate of rates) {
    if (rate.type === "flat") {
      matchingRates.push(rate);
      continue;
    }

    if (rate.type === "price_based") {
      const min = rate.minValue ?? 0;
      const max = rate.maxValue ?? Infinity;
      if (subtotal >= min && subtotal <= max) {
        matchingRates.push(rate);
      }
      continue;
    }

    // type === "weight_based"
    if (hasMissingWeight || weightKg === undefined) {
      missingWeightEncountered = true;
      continue;
    }
    const min = rate.minValue ?? 0;
    const max = rate.maxValue ?? Infinity;
    if (weightKg >= min && weightKg <= max) {
      matchingRates.push(rate);
    }
  }

  return { matchingRates, missingWeightEncountered };
};

/**
 * Deterministic rate tie-breaker according to architecture specification:
 * 1. price ASC (lowest cost wins)
 * 2. min_value DESC (more specific threshold wins)
 * 3. created_at ASC (older configuration wins over newer)
 * 4. id ASC (lexicographical stable tie-break)
 */
export const sortShippingRates = (
  rates: RateEvaluationItem[],
): RateEvaluationItem[] => {
  return [...rates].sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    const aMin = a.minValue ?? 0;
    const bMin = b.minValue ?? 0;
    if (aMin !== bMin) return bMin - aMin; // DESC
    const aTime = a.createdAt?.getTime() ?? 0;
    const bTime = b.createdAt?.getTime() ?? 0;
    if (aTime !== bTime) return aTime - bTime; // ASC
    return a.id.localeCompare(b.id); // ASC
  });
};

export const listShippingZones = requireModule("settings")
  .output(z.array(ShippingZoneOutputSchema))
  .handler(async () => {
    // Correlate rate count per zone
    const zonesWithCount = await db
      .select({
        id: shippingZones.id,
        name: shippingZones.name,
        countries: shippingZones.countries,
        ratesCount: sql<number>`coalesce(count(${shippingRates.id}), 0)::int`,
        createdAt: shippingZones.createdAt,
        updatedAt: shippingZones.updatedAt,
      })
      .from(shippingZones)
      .leftJoin(shippingRates, eq(shippingZones.id, shippingRates.zoneId))
      .groupBy(shippingZones.id)
      .orderBy(asc(shippingZones.name));

    return zonesWithCount.map((zone) => ({
      id: zone.id,
      name: zone.name,
      countries: zone.countries,
      ratesCount: zone.ratesCount,
      createdAt: zone.createdAt.toISOString(),
      updatedAt: zone.updatedAt.toISOString(),
    }));
  });

export const getShippingZone = requireModule("settings")
  .input(z.object({ id: z.string().uuid() }))
  .output(
    ShippingZoneOutputSchema.extend({
      rates: z.array(ShippingRateOutputSchema),
    }),
  )
  .handler(async ({ input }) => {
    const zone = await db.query.shippingZones.findFirst({
      where: (table) => eq(table.id, input.id),
      with: {
        rates: {
          orderBy: [asc(shippingRates.price), asc(shippingRates.name)],
        },
      },
    });

    if (!zone) {
      throw new ORPCError("NOT_FOUND", {
        message: "Shipping zone not found",
      });
    }

    return {
      id: zone.id,
      name: zone.name,
      countries: zone.countries,
      ratesCount: zone.rates.length,
      createdAt: zone.createdAt.toISOString(),
      updatedAt: zone.updatedAt.toISOString(),
      rates: zone.rates.map((r) => ({
        id: r.id,
        zoneId: r.zoneId,
        name: r.name,
        type: r.type,
        price: Number(r.price),
        minValue: r.minValue != null ? Number(r.minValue) : null,
        maxValue: r.maxValue != null ? Number(r.maxValue) : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
  });

export const createShippingZone = requireModule("settings")
  .input(CreateShippingZoneInputSchema)
  .output(ShippingZoneOutputSchema)
  .handler(async ({ input }) => {
    const inserted = await db
      .insert(shippingZones)
      .values({
        name: input.name,
        countries: input.countries.map((c) => c.toUpperCase()),
      })
      .returning();

    const zone = inserted[0];
    return {
      id: zone.id,
      name: zone.name,
      countries: zone.countries,
      ratesCount: 0,
      createdAt: zone.createdAt.toISOString(),
      updatedAt: zone.updatedAt.toISOString(),
    };
  });

export const updateShippingZone = requireModule("settings")
  .input(UpdateShippingZoneInputSchema)
  .output(ShippingZoneOutputSchema)
  .handler(async ({ input }) => {
    const updates: Partial<typeof shippingZones.$inferInsert> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.countries !== undefined) {
      updates.countries = input.countries.map((c) => c.toUpperCase());
    }

    const updated = await db
      .update(shippingZones)
      .set(updates)
      .where(eq(shippingZones.id, input.id))
      .returning();

    if (updated.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Shipping zone not found",
      });
    }

    const record = updated[0];

    // Get rates count
    const [ratesCountRes] = await db
      .select({ count: count() })
      .from(shippingRates)
      .where(eq(shippingRates.zoneId, record.id));

    return {
      id: record.id,
      name: record.name,
      countries: record.countries,
      ratesCount: ratesCountRes.count,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  });

export const deleteShippingZone = requireModule("settings")
  .input(z.object({ id: z.string().uuid() }))
  .output(z.object({ success: z.literal(true) }))
  .handler(async ({ input }) => {
    const deleted = await db
      .delete(shippingZones)
      .where(eq(shippingZones.id, input.id))
      .returning({ id: shippingZones.id });

    if (deleted.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Shipping zone not found",
      });
    }

    return { success: true };
  });

export const listShippingRates = requireModule("settings")
  .input(z.object({ zoneId: z.string().uuid().optional() }).optional())
  .output(z.array(ShippingRateOutputSchema))
  .handler(async ({ input }) => {
    const rates = await db.query.shippingRates.findMany({
      where: input?.zoneId
        ? (table) => eq(table.zoneId, input.zoneId!)
        : undefined,
      orderBy: [asc(shippingRates.price), asc(shippingRates.name)],
    });

    return rates.map((r) => ({
      id: r.id,
      zoneId: r.zoneId,
      name: r.name,
      type: r.type,
      price: Number(r.price),
      minValue: r.minValue != null ? Number(r.minValue) : null,
      maxValue: r.maxValue != null ? Number(r.maxValue) : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  });

export const createShippingRate = requireModule("settings")
  .input(CreateShippingRateInputSchema)
  .output(ShippingRateOutputSchema)
  .handler(async ({ input }) => {
    const zone = await db.query.shippingZones.findFirst({
      where: (table) => eq(table.id, input.zoneId),
    });

    if (!zone) {
      throw new ORPCError("NOT_FOUND", {
        message: "Target shipping zone not found",
      });
    }

    const inserted = await db
      .insert(shippingRates)
      .values({
        zoneId: input.zoneId,
        name: input.name,
        type: input.type,
        price: input.price.toString(),
        minValue: input.minValue != null ? input.minValue.toString() : null,
        maxValue: input.maxValue != null ? input.maxValue.toString() : null,
      })
      .returning();

    const rate = inserted[0];
    return {
      id: rate.id,
      zoneId: rate.zoneId,
      name: rate.name,
      type: rate.type,
      price: Number(rate.price),
      minValue: rate.minValue != null ? Number(rate.minValue) : null,
      maxValue: rate.maxValue != null ? Number(rate.maxValue) : null,
      createdAt: rate.createdAt.toISOString(),
      updatedAt: rate.updatedAt.toISOString(),
    };
  });

export const updateShippingRate = requireModule("settings")
  .input(UpdateShippingRateInputSchema)
  .output(ShippingRateOutputSchema)
  .handler(async ({ input }) => {
    const existing = await db.query.shippingRates.findFirst({
      where: (table) => eq(table.id, input.id),
    });

    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Shipping rate not found",
      });
    }

    const nextType = input.type ?? existing.type;
    const nextMin =
      input.minValue !== undefined
        ? input.minValue
        : existing.minValue != null
          ? Number(existing.minValue)
          : null;
    const nextMax =
      input.maxValue !== undefined
        ? input.maxValue
        : existing.maxValue != null
          ? Number(existing.maxValue)
          : null;

    // `VALIDATION_FAILED` is a documented code, but it is not in oRPC's own
    // status table: without an explicit `status` the client would receive 500
    // for what is a user-input error (TASK-16.5). The input schema's `refine`
    // only sees the request body, so these two checks are what catch a merged
    // state that contradicts the stored row.
    if (nextType === "flat") {
      if (nextMin != null || nextMax != null) {
        throw new ORPCError("VALIDATION_FAILED", {
          status: 400,
          message: "Flat shipping rate cannot have min or max thresholds",
        });
      }
    } else if (nextMin != null && nextMax != null && nextMax < nextMin) {
      throw new ORPCError("VALIDATION_FAILED", {
        status: 400,
        message:
          "Maximum threshold must be greater than or equal to minimum threshold",
      });
    }

    const updates: Partial<typeof shippingRates.$inferInsert> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.type !== undefined) updates.type = input.type;
    if (input.price !== undefined) updates.price = input.price.toString();
    if (input.minValue !== undefined) {
      updates.minValue =
        input.minValue != null ? input.minValue.toString() : null;
    }
    if (input.maxValue !== undefined) {
      updates.maxValue =
        input.maxValue != null ? input.maxValue.toString() : null;
    }

    const updated = await db
      .update(shippingRates)
      .set(updates)
      .where(eq(shippingRates.id, input.id))
      .returning();

    const record = updated[0];
    return {
      id: record.id,
      zoneId: record.zoneId,
      name: record.name,
      type: record.type,
      price: Number(record.price),
      minValue: record.minValue != null ? Number(record.minValue) : null,
      maxValue: record.maxValue != null ? Number(record.maxValue) : null,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    };
  });

export const deleteShippingRate = requireModule("settings")
  .input(z.object({ id: z.string().uuid() }))
  .output(z.object({ success: z.literal(true) }))
  .handler(async ({ input }) => {
    const deleted = await db
      .delete(shippingRates)
      .where(eq(shippingRates.id, input.id))
      .returning({ id: shippingRates.id });

    if (deleted.length === 0) {
      throw new ORPCError("NOT_FOUND", {
        message: "Shipping rate not found",
      });
    }

    return { success: true };
  });

export const calculateShippingFee = requireModule("settings")
  .input(CalculateShippingFeeInputSchema)
  .output(CalculateShippingFeeOutputSchema)
  .handler(async ({ input }) => {
    const countryCode = input.country.toUpperCase();

    // Query zones containing country with rates ordered by tie-breaker rules
    const allZones = await db.query.shippingZones.findMany({
      with: {
        rates: {
          orderBy: [
            asc(shippingRates.price),
            desc(shippingRates.minValue),
            asc(shippingRates.createdAt),
            asc(shippingRates.id),
          ],
        },
      },
    });

    const matchingZones = allZones.filter((zone) =>
      zone.countries.map((c) => c.toUpperCase()).includes(countryCode),
    );

    if (matchingZones.length === 0) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "No shipping rates found for destination country",
        data: { field: "shipping", reason: "no_rate" },
      });
    }

    const candidates: RateEvaluationItem[] = [];
    for (const zone of matchingZones) {
      for (const rate of zone.rates) {
        candidates.push({
          id: rate.id,
          name: rate.name,
          type: rate.type,
          price: Number(rate.price),
          minValue: rate.minValue != null ? Number(rate.minValue) : null,
          maxValue: rate.maxValue != null ? Number(rate.maxValue) : null,
          createdAt: rate.createdAt,
        });
      }
    }

    const { matchingRates, missingWeightEncountered } = matchShippingRates(
      candidates,
      {
        subtotal: input.subtotal,
        weightKg: input.weightKg,
        hasMissingWeight: input.weightKg === undefined,
      },
    );

    if (matchingRates.length === 0) {
      if (missingWeightEncountered && input.weightKg === undefined) {
        throw new ORPCError("UNPROCESSABLE_CONTENT", {
          status: 422,
          message: "Cart items contain variant with unspecified weight",
          data: { field: "shipping", reason: "missing_weight" },
        });
      }
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "No shipping rate matches cart subtotal and weight",
        data: { field: "shipping", reason: "no_rate" },
      });
    }

    const sortedRates = sortShippingRates(matchingRates);
    const chosenRate = sortedRates[0];

    return {
      rateId: chosenRate.id,
      fee: chosenRate.price,
      rates: sortedRates.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        price: r.price,
      })),
    };
  });

export const shippingRouter = {
  listZones: listShippingZones,
  getZone: getShippingZone,
  createZone: createShippingZone,
  updateZone: updateShippingZone,
  deleteZone: deleteShippingZone,
  listRates: listShippingRates,
  createRate: createShippingRate,
  updateRate: updateShippingRate,
  deleteRate: deleteShippingRate,
  calculateFee: calculateShippingFee,
};
