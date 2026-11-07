import { z } from "zod";

import { MAX_VARIANTS_PER_PRODUCT } from "@/orpc/constants.ts";

export const ProductStatusSchema = z.enum(["draft", "active", "archived"]);
export type ProductStatus = z.infer<typeof ProductStatusSchema>;

export const ProductMediaTypeSchema = z.enum(["image", "video"]);
export type ProductMediaType = z.infer<typeof ProductMediaTypeSchema>;

export const ProductOptionInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1, "Option name is required"),
  position: z.number().int().min(0).default(0),
  values: z
    .array(z.string().min(1, "Option value cannot be empty"))
    .min(1, "Option must have at least one value"),
});
export type ProductOptionInput = z.infer<typeof ProductOptionInputSchema>;

export const ProductVariantInputSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().min(1, "Variant title is required"),
  sku: z.string().min(1, "SKU is required").max(100),
  barcode: z.string().max(100).optional().nullable(),
  price: z.number().min(0, "Price must be >= 0"),
  compareAtPrice: z
    .number()
    .min(0, "Compare at price must be >= 0")
    .optional()
    .nullable(),
  costPrice: z.number().min(0, "Cost price must be >= 0").optional().nullable(),
  weight: z.number().min(0, "Weight must be >= 0").optional().nullable(),
  optionValues: z.record(z.string(), z.string()).optional(),
  initialStock: z
    .array(
      z.object({
        locationId: z.string().uuid(),
        available: z.number().int().min(0),
      }),
    )
    .optional(),
});
export type ProductVariantInput = z.infer<typeof ProductVariantInputSchema>;

export const ProductMediaInputSchema = z.object({
  id: z.string().uuid().optional(),
  url: z.string().url("Valid media URL is required"),
  altText: z.string().optional().nullable(),
  position: z.number().int().min(0).default(0),
  mediaType: ProductMediaTypeSchema.default("image"),
  variantId: z.string().uuid().optional().nullable(),
});
export type ProductMediaInput = z.infer<typeof ProductMediaInputSchema>;

export const MAX_PRODUCT_TAGS = 20;
export const MAX_TAG_LENGTH = 64;

export const ProductTagSchema = z
  .string()
  .trim()
  .min(1, "Tag cannot be empty")
  .max(MAX_TAG_LENGTH, `Tag cannot exceed ${MAX_TAG_LENGTH} characters`);

export const ProductTagsSchema = z
  .array(ProductTagSchema)
  .max(MAX_PRODUCT_TAGS, `Maximum ${MAX_PRODUCT_TAGS} tags per product`)
  .superRefine((tags, ctx) => {
    const seen = new Set<string>();
    for (const t of tags) {
      const normalized = t.trim().toLowerCase();
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Duplicate tags are not allowed (case-insensitive)",
        });
        return;
      }
      seen.add(normalized);
    }
  });

export const CreateProductInputSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  slug: z.string().min(1).max(255).optional(),
  description: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  productType: z.string().optional().nullable(),
  status: ProductStatusSchema.default("draft"),
  tags: ProductTagsSchema.optional(),
  options: z.array(ProductOptionInputSchema).default([]),
  variants: z
    .array(ProductVariantInputSchema)
    .min(1, "At least one variant is required")
    .max(
      MAX_VARIANTS_PER_PRODUCT,
      `Maximum ${MAX_VARIANTS_PER_PRODUCT} variants per product`,
    ),
  media: z.array(ProductMediaInputSchema).optional().default([]),
});
export type CreateProductInput = z.infer<typeof CreateProductInputSchema>;

export const UpdateProductInputSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1, "Title is required").max(255).optional(),
  slug: z.string().min(1).max(255).optional(),
  description: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  productType: z.string().optional().nullable(),
  status: ProductStatusSchema.optional(),
  tags: ProductTagsSchema.optional(),
  options: z.array(ProductOptionInputSchema).optional(),
  variants: z
    .array(ProductVariantInputSchema)
    .min(1, "At least one variant is required")
    .max(
      MAX_VARIANTS_PER_PRODUCT,
      `Maximum ${MAX_VARIANTS_PER_PRODUCT} variants per product`,
    )
    .optional(),
  media: z.array(ProductMediaInputSchema).optional(),
});
export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>;

export const ListProductsInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  status: z.enum(["all", "active", "draft", "archived"]).default("all"),
  q: z.string().optional().default(""),
});
export type ListProductsInput = z.infer<typeof ListProductsInputSchema>;

export const ProductListItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  sku: z.string(),
  status: ProductStatusSchema,
  inventory: z.number().int(),
  priceMin: z.number(),
  priceMax: z.number(),
  category: z.string(),
  vendor: z.string().nullable().optional(),
  productType: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  thumbnailUrl: z.string().nullable().optional(),
  updatedAt: z.string(),
  createdAt: z.string(),
  variantsCount: z.number().int(),
});
export type ProductListItem = z.infer<typeof ProductListItemSchema>;

export const ListProductsOutputSchema = z.object({
  items: z.array(ProductListItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListProductsOutput = z.infer<typeof ListProductsOutputSchema>;

export const GetProductInputSchema = z.object({
  id: z.string().uuid(),
});
export type GetProductInput = z.infer<typeof GetProductInputSchema>;

export const ProductDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  vendor: z.string().nullable().optional(),
  productType: z.string().nullable().optional(),
  tags: z.array(z.string()).default([]),
  status: ProductStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  options: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      position: z.number().int(),
      values: z.array(
        z.object({
          id: z.string().uuid(),
          value: z.string(),
          position: z.number().int(),
        }),
      ),
    }),
  ),
  variants: z.array(
    z.object({
      id: z.string().uuid(),
      productId: z.string().uuid(),
      title: z.string(),
      sku: z.string(),
      barcode: z.string().nullable().optional(),
      price: z.number(),
      compareAtPrice: z.number().nullable().optional(),
      costPrice: z.number().nullable().optional(),
      weight: z.number().nullable().optional(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  media: z.array(
    z.object({
      id: z.string().uuid(),
      productId: z.string().uuid(),
      variantId: z.string().uuid().nullable().optional(),
      url: z.string(),
      altText: z.string().nullable().optional(),
      position: z.number().int(),
      mediaType: ProductMediaTypeSchema,
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
});
export type ProductDetail = z.infer<typeof ProductDetailSchema>;

export const ProductMutationOutputSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  status: ProductStatusSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type ProductMutationOutput = z.infer<typeof ProductMutationOutputSchema>;

export const ArchiveProductInputSchema = z.object({
  id: z.string().uuid(),
});
export type ArchiveProductInput = z.infer<typeof ArchiveProductInputSchema>;

export const DeleteProductInputSchema = z.object({
  id: z.string().uuid(),
});
export type DeleteProductInput = z.infer<typeof DeleteProductInputSchema>;

export const GenerateVariantCombinationsInputSchema = z.object({
  baseSku: z.string().optional().default("PROD"),
  basePrice: z.number().min(0, "Base price must be >= 0").default(0),
  options: z
    .array(
      z.object({
        name: z.string().min(1, "Option name is required"),
        values: z
          .array(z.string().min(1, "Option value is required"))
          .min(1, "Option must have at least one value"),
      }),
    )
    .min(1, "At least one option is required"),
});
export type GenerateVariantCombinationsInput = z.infer<
  typeof GenerateVariantCombinationsInputSchema
>;

export const GeneratedVariantSchema = z.object({
  title: z.string(),
  sku: z.string(),
  price: z.number(),
  optionValues: z.record(z.string(), z.string()),
});
export type GeneratedVariant = z.infer<typeof GeneratedVariantSchema>;

export const GenerateVariantCombinationsOutputSchema = z.object({
  combinations: z.array(GeneratedVariantSchema),
  count: z.number().int(),
});
export type GenerateVariantCombinationsOutput = z.infer<
  typeof GenerateVariantCombinationsOutputSchema
>;

export const GeneratePresignedUrlInputSchema = z.object({
  filename: z.string().min(1, "Filename is required").max(255),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z
    .number()
    .int()
    .max(10 * 1024 * 1024, "Max image size is 10MB"),
  scope: z.enum(["product", "collection", "banner"]).default("product"),
  entityId: z.string().uuid().optional(),
});
export type GeneratePresignedUrlInput = z.infer<
  typeof GeneratePresignedUrlInputSchema
>;

export const GeneratePresignedUrlOutputSchema = z.object({
  uploadUrl: z.string().url(),
  fields: z.record(z.string(), z.string()),
  key: z.string(),
  fileUrl: z.string().url(),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  expiresInSeconds: z.number().int().default(300),
});
export type GeneratePresignedUrlOutput = z.infer<
  typeof GeneratePresignedUrlOutputSchema
>;

export const GetStorageStatusOutputSchema = z.object({
  configured: z.boolean(),
  missing: z.array(z.string()),
});
export type GetStorageStatusOutput = z.infer<
  typeof GetStorageStatusOutputSchema
>;
