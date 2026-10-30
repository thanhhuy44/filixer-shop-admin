import { z } from "zod";

export const CollectionTypeSchema = z.enum(["manual", "smart"]);
export type CollectionType = z.infer<typeof CollectionTypeSchema>;

export const CollectionRulesMatchPolicySchema = z.enum(["all", "any"]);
export type CollectionRulesMatchPolicy = z.infer<
  typeof CollectionRulesMatchPolicySchema
>;

export const CollectionRuleColumnSchema = z.enum([
  "tag",
  "price",
  "vendor",
  "title",
]);
export type CollectionRuleColumn = z.infer<typeof CollectionRuleColumnSchema>;

export const CollectionRuleRelationSchema = z.enum([
  "equals",
  "contains",
  "greater_than",
  "less_than",
]);
export type CollectionRuleRelation = z.infer<
  typeof CollectionRuleRelationSchema
>;

export const VALID_RELATIONS_BY_COLUMN: Record<
  CollectionRuleColumn,
  readonly CollectionRuleRelation[]
> = {
  title: ["equals", "contains"],
  vendor: ["equals", "contains"],
  tag: ["equals", "contains"],
  price: ["equals", "greater_than", "less_than"],
};

export const CollectionRuleInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    column: CollectionRuleColumnSchema,
    relation: CollectionRuleRelationSchema,
    condition: z.string().min(1, "Condition is required"),
  })
  .superRefine((val, ctx) => {
    const allowedRelations = VALID_RELATIONS_BY_COLUMN[val.column];
    if (!allowedRelations.includes(val.relation)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["relation"],
        message: `Relation "${val.relation}" is not supported for column "${val.column}". Allowed: ${allowedRelations.join(", ")}`,
      });
    }

    if (val.column === "price") {
      const trimmed = val.condition.trim();
      const num = Number(trimmed);
      if (
        trimmed === "" ||
        Number.isNaN(num) ||
        num < 0 ||
        !Number.isFinite(num)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["condition"],
          message: "Price condition must be a non-negative number",
        });
      }
    }
  });
export type CollectionRuleInput = z.infer<typeof CollectionRuleInputSchema>;

export const CreateCollectionInputSchema = z.object({
  title: z.string().min(1, "Title is required").max(255),
  slug: z.string().min(1).max(255).optional(),
  description: z.string().optional().nullable(),
  type: CollectionTypeSchema.default("manual"),
  rulesMatchPolicy: CollectionRulesMatchPolicySchema.default("all"),
  imageUrl: z.string().url().optional().nullable(),
  isPublished: z.boolean().default(true),
  productIds: z.array(z.string().uuid()).optional().default([]),
  rules: z.array(CollectionRuleInputSchema).optional().default([]),
});
export type CreateCollectionInput = z.infer<typeof CreateCollectionInputSchema>;

export const UpdateCollectionInputSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1, "Title is required").max(255).optional(),
  slug: z.string().min(1).max(255).optional(),
  description: z.string().optional().nullable(),
  type: CollectionTypeSchema.optional(),
  rulesMatchPolicy: CollectionRulesMatchPolicySchema.optional(),
  imageUrl: z.string().url().optional().nullable(),
  isPublished: z.boolean().optional(),
  productIds: z.array(z.string().uuid()).optional(),
  rules: z.array(CollectionRuleInputSchema).optional(),
});
export type UpdateCollectionInput = z.infer<typeof UpdateCollectionInputSchema>;

export const ListCollectionsInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  type: z.enum(["all", "manual", "smart"]).default("all"),
  status: z.enum(["all", "published", "draft"]).default("all"),
  q: z.string().optional().default(""),
});
export type ListCollectionsInput = z.infer<typeof ListCollectionsInputSchema>;

export const CollectionListItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  type: CollectionTypeSchema,
  rulesMatchPolicy: CollectionRulesMatchPolicySchema,
  imageUrl: z.string().nullable().optional(),
  isPublished: z.boolean(),
  productCount: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CollectionListItem = z.infer<typeof CollectionListItemSchema>;

export const ListCollectionsOutputSchema = z.object({
  items: z.array(CollectionListItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListCollectionsOutput = z.infer<typeof ListCollectionsOutputSchema>;

export const GetCollectionInputSchema = z.object({
  id: z.string().uuid(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
export type GetCollectionInput = z.infer<typeof GetCollectionInputSchema>;

export const CollectionProductItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  sku: z.string(),
  priceMin: z.number(),
  priceMax: z.number(),
  thumbnailUrl: z.string().nullable().optional(),
  position: z.number().int().optional(),
});
export type CollectionProductItem = z.infer<typeof CollectionProductItemSchema>;

export const CollectionDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  type: CollectionTypeSchema,
  rulesMatchPolicy: CollectionRulesMatchPolicySchema,
  imageUrl: z.string().nullable().optional(),
  isPublished: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  productCount: z.number().int(),
  rules: z.array(
    z.object({
      id: z.string().uuid(),
      column: CollectionRuleColumnSchema,
      relation: CollectionRuleRelationSchema,
      condition: z.string(),
    }),
  ),
  products: z.object({
    items: z.array(CollectionProductItemSchema),
    total: z.number().int(),
    page: z.number().int(),
    limit: z.number().int(),
    totalPages: z.number().int(),
  }),
});
export type CollectionDetail = z.infer<typeof CollectionDetailSchema>;

export const CollectionMutationOutputSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string(),
  type: CollectionTypeSchema,
  isPublished: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type CollectionMutationOutput = z.infer<
  typeof CollectionMutationOutputSchema
>;

export const DeleteCollectionInputSchema = z.object({
  id: z.string().uuid(),
});
export type DeleteCollectionInput = z.infer<typeof DeleteCollectionInputSchema>;

export const AddCollectionProductsInputSchema = z.object({
  collectionId: z.string().uuid(),
  productIds: z.array(z.string().uuid()).min(1),
});
export type AddCollectionProductsInput = z.infer<
  typeof AddCollectionProductsInputSchema
>;

export const RemoveCollectionProductsInputSchema = z.object({
  collectionId: z.string().uuid(),
  productIds: z.array(z.string().uuid()).min(1),
});
export type RemoveCollectionProductsInput = z.infer<
  typeof RemoveCollectionProductsInputSchema
>;

export const ReorderCollectionProductsInputSchema = z.object({
  collectionId: z.string().uuid(),
  productPositions: z
    .array(
      z.object({
        productId: z.string().uuid(),
        position: z.number().int().min(0),
      }),
    )
    .min(1),
});
export type ReorderCollectionProductsInput = z.infer<
  typeof ReorderCollectionProductsInputSchema
>;

export const PreviewCollectionRuleInputSchema = z.object({
  rulesMatchPolicy: CollectionRulesMatchPolicySchema.default("all"),
  rules: z
    .array(CollectionRuleInputSchema)
    .min(1, "At least one rule is required"),
  sampleLimit: z.number().int().min(0).max(20).default(5),
});
export type PreviewCollectionRuleInput = z.infer<
  typeof PreviewCollectionRuleInputSchema
>;

export const PreviewCollectionRuleOutputSchema = z.object({
  count: z.number().int(),
  sampleProducts: z.array(CollectionProductItemSchema),
});
export type PreviewCollectionRuleOutput = z.infer<
  typeof PreviewCollectionRuleOutputSchema
>;
