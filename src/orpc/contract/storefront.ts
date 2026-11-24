import { oc } from "@orpc/contract";
import { z } from "zod";

const Money = z.number();

export const StorefrontProductCard = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  priceMin: Money,
  priceMax: Money,
  compareAtPriceMax: Money.nullable(),
  thumbnailUrl: z.string().nullable(),
  hoverImageUrl: z.string().nullable(),
  colors: z.array(z.string()),
  available: z.boolean(),
  tags: z.array(z.string()),
});
export type StorefrontProductCard = z.infer<typeof StorefrontProductCard>;

export const StorefrontProductDetail = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  tags: z.array(z.string()),
  options: z.array(
    z.object({
      name: z.string(),
      values: z.array(z.string()),
    }),
  ),
  variants: z.array(
    z.object({
      id: z.string().uuid(),
      title: z.string(),
      optionValues: z.record(z.string(), z.string()),
      price: Money,
      compareAtPrice: Money.nullable(),
      available: z.boolean(),
    }),
  ),
  media: z.array(
    z.object({
      url: z.string(),
      altText: z.string().nullable(),
      variantId: z.string().uuid().nullable(),
      mediaType: z.enum(["image", "video"]),
    }),
  ),
});
export type StorefrontProductDetail = z.infer<typeof StorefrontProductDetail>;

export const StorefrontCollection = z.object({
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
});
export type StorefrontCollection = z.infer<typeof StorefrontCollection>;

export const StorefrontPageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
  });

/**
 * OpenAPI-only metadata (TASK-16.4). The generator reads `route.spec` off the
 * **contract** — a `.route()` on the `implement(...)` side is ignored, measured
 * on `@orpc/openapi` 1.15.0 — so the storefront scheme is declared next to the
 * paths it applies to. The function form receives the generated operation and
 * adds one field, keeping the operationId, parameters and responses intact.
 */
const withStorefrontKey = <T extends object>(operation: T): T => ({
  ...operation,
  security: [{ storefrontKey: [] }],
});

export const storefrontContract = {
  catalog: {
    list: oc
      .input(
        z.object({
          page: z.number().int().min(1).default(1),
          limit: z.number().int().min(1).max(48).default(24),
          collection: z.string().optional(),
          q: z.string().max(100).optional(),
          sort: z.enum(["newest", "price-asc", "price-desc"]).default("newest"),
        }),
      )
      .output(StorefrontPageSchema(StorefrontProductCard))
      .route({ spec: withStorefrontKey }),
    bySlug: oc
      .input(
        z.object({
          slug: z.string().min(1),
        }),
      )
      .output(StorefrontProductDetail)
      .route({ spec: withStorefrontKey }),
  },
  collections: {
    list: oc
      .output(z.array(StorefrontCollection))
      .route({ spec: withStorefrontKey }),
    bySlug: oc
      .input(
        z.object({
          slug: z.string().min(1),
          page: z.number().int().min(1).default(1),
          limit: z.number().int().min(1).max(48).default(24),
        }),
      )
      .output(
        StorefrontCollection.extend({
          products: StorefrontPageSchema(StorefrontProductCard),
        }),
      )
      .route({ spec: withStorefrontKey }),
  },
};
