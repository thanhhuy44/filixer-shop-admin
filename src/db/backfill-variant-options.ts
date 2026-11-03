import { asc } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  productOptions,
  productOptionValues,
  productVariantOptionValues,
  productVariants,
} from "@/db/schema.ts";
import { buildVariantOptionValueLinks } from "@/orpc/router/products.ts";

export interface BackfillSummary {
  productsProcessed: number;
  variantsProcessed: number;
  linksCreated: number;
  unmatchedVariants: number;
}

/**
 * Backfills `product_variant_option_values` junction table by parsing existing variant titles
 * or options. Idempotent: uses ON CONFLICT DO NOTHING so running multiple times produces no duplicates.
 */
export const backfillVariantOptionValues = async (
  dbInstance = db,
): Promise<BackfillSummary> => {
  const allProducts = await dbInstance.query.products.findMany({
    with: {
      options: {
        with: {
          values: {
            orderBy: [asc(productOptionValues.position)],
          },
        },
        orderBy: [asc(productOptions.position)],
      },
      variants: {
        orderBy: [asc(productVariants.createdAt)],
      },
    },
  });

  let totalVariants = 0;
  let unmatchedVariants = 0;
  const allLinksToInsert: Array<{ variantId: string; optionValueId: string }> =
    [];

  for (const prod of allProducts) {
    totalVariants += prod.variants.length;

    if (prod.options.length === 0) {
      continue;
    }

    const options = prod.options.map((opt) => ({
      name: opt.name,
      values: opt.values.map((v) => ({ id: v.id, value: v.value })),
    }));

    const links = buildVariantOptionValueLinks(
      options,
      prod.variants.map((v) => ({ id: v.id, title: v.title })),
    );

    // Check for unmatched variants
    for (const v of prod.variants) {
      if (v.title === "Default Title") continue;
      const matched = links.some((l) => l.variantId === v.id);
      if (!matched) {
        unmatchedVariants++;
        console.warn(
          `[backfill] Warning: Variant "${v.title}" (id: ${v.id}) on product "${prod.title}" (id: ${prod.id}) could not be matched to any option value.`,
        );
      }
    }

    allLinksToInsert.push(...links);
  }

  let linksCreated = 0;
  if (allLinksToInsert.length > 0) {
    // Insert in batches of 100 to avoid parameter limits
    const BATCH_SIZE = 100;
    for (let i = 0; i < allLinksToInsert.length; i += BATCH_SIZE) {
      const batch = allLinksToInsert.slice(i, i + BATCH_SIZE);
      const inserted = await dbInstance
        .insert(productVariantOptionValues)
        .values(batch)
        .onConflictDoNothing()
        .returning();
      linksCreated += inserted.length;
    }
  }

  return {
    productsProcessed: allProducts.length,
    variantsProcessed: totalVariants,
    linksCreated,
    unmatchedVariants,
  };
};

// Auto-run if executed as CLI entrypoint
if (import.meta.main) {
  backfillVariantOptionValues()
    .then((summary) => {
      console.log(
        `[backfill] Complete: ${summary.productsProcessed} products, ${summary.variantsProcessed} variants, ${summary.linksCreated} links created, ${summary.unmatchedVariants} unmatched warnings.`,
      );
      process.exit(0);
    })
    .catch((err) => {
      console.error("[backfill] Failed:", err);
      process.exit(1);
    });
}
