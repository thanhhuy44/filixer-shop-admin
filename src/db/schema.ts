import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { MAX_VARIANTS_PER_PRODUCT } from "@/orpc/constants.ts";

export const staffRoleEnum = pgEnum("staff_role", [
  "owner",
  "manager",
  "fulfillment",
  "marketing",
]);

export const staffStatusEnum = pgEnum("staff_status", [
  "active",
  "invited",
  "suspended",
]);

export const productStatusEnum = pgEnum("product_status", [
  "draft",
  "active",
  "archived",
]);

export const productMediaTypeEnum = pgEnum("product_media_type", [
  "image",
  "video",
]);

export const collectionTypeEnum = pgEnum("collection_type", [
  "manual",
  "smart",
]);

export const collectionRulesMatchPolicyEnum = pgEnum(
  "collection_rules_match_policy",
  ["all", "any"],
);

export const collectionRuleColumnEnum = pgEnum("collection_rule_column", [
  "tag",
  "price",
  "vendor",
  "title",
]);

export const collectionRuleRelationEnum = pgEnum("collection_rule_relation", [
  "equals",
  "contains",
  "greater_than",
  "less_than",
]);

export const discountTypeEnum = pgEnum("discount_type", [
  "percentage",
  "fixed_amount",
  "free_shipping",
]);

export const discountAppliesToEnum = pgEnum("discount_applies_to", [
  "all_products",
  "specific_collections",
  "specific_products",
]);

export const discountMinRequirementEnum = pgEnum("discount_min_requirement", [
  "none",
  "minimum_amount",
  "minimum_quantity",
]);

export const orderStatusEnum = pgEnum("order_status", [
  "open",
  "archived",
  "cancelled",
]);

export const orderFinancialStatusEnum = pgEnum("order_financial_status", [
  "pending",
  "paid",
  "partially_refunded",
  "refunded",
]);

export const orderFulfillmentStatusEnum = pgEnum("order_fulfillment_status", [
  "unfulfilled",
  "partially_fulfilled",
  "fulfilled",
]);

export const orderPaymentMethodEnum = pgEnum("order_payment_method", [
  "cod",
  "bank_transfer",
  "vnpay",
]);

export const orderFulfillmentRecordStatusEnum = pgEnum(
  "order_fulfillment_record_status",
  ["success", "cancelled"],
);

export const shippingRateTypeEnum = pgEnum("shipping_rate_type", [
  "flat",
  "price_based",
  "weight_based",
]);

export const paymentProviderEnum = pgEnum("payment_provider", [
  "cod",
  "bank_transfer",
  "vnpay",
]);

export const campaignStatusEnum = pgEnum("campaign_status", [
  "draft",
  "scheduled",
  "active",
  "ended",
]);

export const bannerPlacementEnum = pgEnum("banner_placement", [
  "home_hero",
  "category_top",
  "cart_drawer",
]);

export const orderNumberSeq = pgSequence("order_number_seq", {
  startWith: 1001,
  increment: 1,
});

export { MAX_VARIANTS_PER_PRODUCT };

export const todos = pgTable("todos", {
  id: uuid().primaryKey().defaultRandom(),
  title: text().notNull(),
  createdAt: timestamp("created_at", {
    withTimezone: true,
    mode: "date",
  }).defaultNow(),
});

export const stores = pgTable("stores", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  name: text("name").notNull(),
  contactEmail: text("contact_email"),
  currency: text("currency").default("VND").notNull(),
  locale: text("locale").default("vi-VN").notNull(),
  timezone: text("timezone").default("Asia/Ho_Chi_Minh").notNull(),
  weightUnit: text("weight_unit").default("kg").notNull(),
  dimensionUnit: text("dimension_unit").default("cm").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const user = pgTable("user", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const staffMembers = pgTable(
  "staff_members",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    role: staffRoleEnum("role").notNull(),
    status: staffStatusEnum("status").default("active").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("staff_members_user_id_store_id_unique").on(
      table.userId,
      table.storeId,
    ),
    index("staff_members_user_id_idx").on(table.userId),
    index("staff_members_store_id_idx").on(table.storeId),
  ],
);

export const session = pgTable(
  "session",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "date",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const storesRelations = relations(stores, ({ many }) => ({
  staffMembers: many(staffMembers),
}));

export const staffMembersRelations = relations(staffMembers, ({ one }) => ({
  store: one(stores, {
    fields: [staffMembers.storeId],
    references: [stores.id],
  }),
  user: one(user, {
    fields: [staffMembers.userId],
    references: [user.id],
  }),
}));

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  staffMembers: many(staffMembers),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const products = pgTable(
  "products",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    vendor: text("vendor"),
    productType: text("product_type"),
    tags: text("tags")
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    status: productStatusEnum("status").default("draft").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("products_status_idx").on(table.status),
    index("products_created_at_idx").on(table.createdAt.desc()),
    index("products_updated_at_idx").on(table.updatedAt.desc()),
  ],
);

export const productOptions = pgTable(
  "product_options",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("product_options_product_id_idx").on(table.productId)],
);

export const productOptionValues = pgTable(
  "product_option_values",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    optionId: uuid("option_id")
      .notNull()
      .references(() => productOptions.id, { onDelete: "cascade" }),
    value: text("value").notNull(),
    position: integer("position").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("product_option_values_option_id_idx").on(table.optionId)],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    sku: text("sku").notNull(),
    barcode: text("barcode"),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    compareAtPrice: numeric("compare_at_price", { precision: 12, scale: 2 }),
    costPrice: numeric("cost_price", { precision: 12, scale: 2 }),
    weight: numeric("weight", { precision: 8, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("product_variants_product_id_sku_unique").on(
      table.productId,
      table.sku,
    ),
    uniqueIndex("product_variants_sku_lower_unique").on(sql`lower("sku")`),
    index("product_variants_product_id_idx").on(table.productId),
    index("product_variants_sku_idx").on(table.sku),
    index("product_variants_barcode_idx").on(table.barcode),
  ],
);

export const productVariantOptionValues = pgTable(
  "product_variant_option_values",
  {
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    optionValueId: uuid("option_value_id")
      .notNull()
      .references(() => productOptionValues.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "product_variant_option_values_variant_id_option_value_id_pk",
      columns: [table.variantId, table.optionValueId],
    }),
    index("product_variant_option_values_variant_id_idx").on(table.variantId),
    index("product_variant_option_values_option_value_id_idx").on(
      table.optionValueId,
    ),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => productVariants.id, {
      onDelete: "set null",
    }),
    url: text("url").notNull(),
    altText: text("alt_text"),
    position: integer("position").default(0).notNull(),
    mediaType: productMediaTypeEnum("media_type").default("image").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("product_media_product_id_idx").on(table.productId),
    index("product_media_variant_id_idx").on(table.variantId),
  ],
);

export const productsRelations = relations(products, ({ many }) => ({
  options: many(productOptions),
  variants: many(productVariants),
  media: many(productMedia),
  collectionProducts: many(collectionProducts),
}));

export const productOptionsRelations = relations(
  productOptions,
  ({ one, many }) => ({
    product: one(products, {
      fields: [productOptions.productId],
      references: [products.id],
    }),
    values: many(productOptionValues),
  }),
);

export const productOptionValuesRelations = relations(
  productOptionValues,
  ({ one, many }) => ({
    option: one(productOptions, {
      fields: [productOptionValues.optionId],
      references: [productOptions.id],
    }),
    variantOptionValues: many(productVariantOptionValues),
  }),
);

export const productVariantsRelations = relations(
  productVariants,
  ({ one, many }) => ({
    product: one(products, {
      fields: [productVariants.productId],
      references: [products.id],
    }),
    media: many(productMedia),
    inventoryLevels: many(inventoryLevels),
    adjustments: many(inventoryAdjustments),
    optionValues: many(productVariantOptionValues),
  }),
);

export const productVariantOptionValuesRelations = relations(
  productVariantOptionValues,
  ({ one }) => ({
    variant: one(productVariants, {
      fields: [productVariantOptionValues.variantId],
      references: [productVariants.id],
    }),
    optionValue: one(productOptionValues, {
      fields: [productVariantOptionValues.optionValueId],
      references: [productOptionValues.id],
    }),
  }),
);

export const productMediaRelations = relations(productMedia, ({ one }) => ({
  product: one(products, {
    fields: [productMedia.productId],
    references: [products.id],
  }),
  variant: one(productVariants, {
    fields: [productMedia.variantId],
    references: [productVariants.id],
  }),
}));

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductOption = typeof productOptions.$inferSelect;
export type NewProductOption = typeof productOptions.$inferInsert;
export type ProductOptionValue = typeof productOptionValues.$inferSelect;
export type NewProductOptionValue = typeof productOptionValues.$inferInsert;
export type ProductVariant = typeof productVariants.$inferSelect;
export type NewProductVariant = typeof productVariants.$inferInsert;
export type ProductVariantOptionValue =
  typeof productVariantOptionValues.$inferSelect;
export type NewProductVariantOptionValue =
  typeof productVariantOptionValues.$inferInsert;
export type ProductMedia = typeof productMedia.$inferSelect;
export type NewProductMedia = typeof productMedia.$inferInsert;

export const collections = pgTable(
  "collections",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    type: collectionTypeEnum("type").default("manual").notNull(),
    rulesMatchPolicy: collectionRulesMatchPolicyEnum("rules_match_policy")
      .default("all")
      .notNull(),
    imageUrl: text("image_url"),
    isPublished: boolean("is_published").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("collections_type_idx").on(table.type),
    index("collections_is_published_idx").on(table.isPublished),
  ],
);

export const collectionRules = pgTable(
  "collection_rules",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    column: collectionRuleColumnEnum("column").notNull(),
    relation: collectionRuleRelationEnum("relation").notNull(),
    condition: text("condition").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("collection_rules_collection_id_idx").on(table.collectionId),
  ],
);

export const collectionProducts = pgTable(
  "collection_products",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "collection_products_collection_id_product_id_pk",
      columns: [table.collectionId, table.productId],
    }),
    index("collection_products_collection_id_idx").on(table.collectionId),
    index("collection_products_product_id_idx").on(table.productId),
  ],
);

export const collectionsRelations = relations(collections, ({ many }) => ({
  rules: many(collectionRules),
  products: many(collectionProducts),
}));

export const collectionRulesRelations = relations(
  collectionRules,
  ({ one }) => ({
    collection: one(collections, {
      fields: [collectionRules.collectionId],
      references: [collections.id],
    }),
  }),
);

export const collectionProductsRelations = relations(
  collectionProducts,
  ({ one }) => ({
    collection: one(collections, {
      fields: [collectionProducts.collectionId],
      references: [collections.id],
    }),
    product: one(products, {
      fields: [collectionProducts.productId],
      references: [products.id],
    }),
  }),
);

export type Collection = typeof collections.$inferSelect;
export type NewCollection = typeof collections.$inferInsert;
export type CollectionRule = typeof collectionRules.$inferSelect;
export type NewCollectionRule = typeof collectionRules.$inferInsert;
export type CollectionProduct = typeof collectionProducts.$inferSelect;
export type NewCollectionProduct = typeof collectionProducts.$inferInsert;

export const INVENTORY_REASONS = [
  "received",
  "damaged",
  "inventory_count",
  "fulfillment",
  "correction",
  "transfer",
] as const;
export type InventoryReason = (typeof INVENTORY_REASONS)[number];

export const inventoryAdjustmentReasonEnum = pgEnum(
  "inventory_adjustment_reason",
  INVENTORY_REASONS,
);

export const locations = pgTable(
  "locations",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    name: text("name").notNull(),
    addressLine1: text("address_line1"),
    addressLine2: text("address_line2"),
    city: text("city"),
    country: text("country").default("VN").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    isFulfillmentOrigin: boolean("is_fulfillment_origin")
      .default(true)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("locations_is_active_idx").on(table.isActive)],
);

export const inventoryLevels = pgTable(
  "inventory_levels",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    quantity: integer("quantity").default(0).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("inventory_levels_variant_id_location_id_unique").on(
      table.variantId,
      table.locationId,
    ),
    check(
      "inventory_levels_quantity_non_negative",
      sql`${table.quantity} >= 0`,
    ),
    index("inventory_levels_variant_id_idx").on(table.variantId),
    index("inventory_levels_location_id_idx").on(table.locationId),
    index("inventory_levels_location_updated_at_idx").on(
      table.locationId,
      table.updatedAt.desc(),
    ),
  ],
);

export const inventoryAdjustments = pgTable(
  "inventory_adjustments",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    staffId: uuid("staff_id").references(() => staffMembers.id, {
      onDelete: "set null",
    }),
    delta: integer("delta").notNull(),
    reason: inventoryAdjustmentReasonEnum("reason").notNull(),
    note: text("note"),
    referenceId: uuid("reference_id"),
    previousQuantity: integer("previous_quantity").notNull(),
    newQuantity: integer("new_quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("inventory_adjustments_delta_non_zero", sql`${table.delta} != 0`),
    index("inventory_adjustments_variant_id_idx").on(table.variantId),
    index("inventory_adjustments_location_id_idx").on(table.locationId),
    index("inventory_adjustments_reference_id_idx").on(table.referenceId),
    index("inventory_adjustments_created_at_idx").on(table.createdAt),
    index("inventory_adjustments_variant_id_created_at_idx").on(
      table.variantId,
      table.createdAt.desc(),
    ),
    index("inventory_adjustments_staff_id_idx").on(table.staffId),
  ],
);

export const locationsRelations = relations(locations, ({ many }) => ({
  inventoryLevels: many(inventoryLevels),
  adjustments: many(inventoryAdjustments),
}));

export const inventoryLevelsRelations = relations(
  inventoryLevels,
  ({ one }) => ({
    variant: one(productVariants, {
      fields: [inventoryLevels.variantId],
      references: [productVariants.id],
    }),
    location: one(locations, {
      fields: [inventoryLevels.locationId],
      references: [locations.id],
    }),
  }),
);

export const inventoryAdjustmentsRelations = relations(
  inventoryAdjustments,
  ({ one }) => ({
    variant: one(productVariants, {
      fields: [inventoryAdjustments.variantId],
      references: [productVariants.id],
    }),
    location: one(locations, {
      fields: [inventoryAdjustments.locationId],
      references: [locations.id],
    }),
    staff: one(staffMembers, {
      fields: [inventoryAdjustments.staffId],
      references: [staffMembers.id],
    }),
  }),
);

export type Location = typeof locations.$inferSelect;
export type NewLocation = typeof locations.$inferInsert;
export type InventoryLevel = typeof inventoryLevels.$inferSelect;
export type NewInventoryLevel = typeof inventoryLevels.$inferInsert;
export type InventoryAdjustment = typeof inventoryAdjustments.$inferSelect;
export type NewInventoryAdjustment = typeof inventoryAdjustments.$inferInsert;

export const customers = pgTable(
  "customers",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text("email"),
    phone: text("phone"),
    tags: text("tags")
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("customers_email_lower_unique")
      .on(sql`lower(${table.email})`)
      .where(sql`${table.email} is not null`),
    index("customers_phone_idx").on(table.phone),
    index("customers_created_at_idx").on(table.createdAt),
  ],
);

export const customerAddresses = pgTable(
  "customer_addresses",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    firstName: text("first_name"),
    lastName: text("last_name"),
    company: text("company"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city").notNull(),
    province: text("province"),
    country: text("country").default("VN").notNull(),
    postalCode: text("postal_code"),
    phone: text("phone"),
    isDefault: boolean("is_default").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("customer_addresses_customer_id_idx").on(table.customerId),
    uniqueIndex("customer_addresses_customer_id_default_unique")
      .on(table.customerId)
      .where(sql`${table.isDefault} = true`),
  ],
);

export const customerNotes = pgTable(
  "customer_notes",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => user.id, {
      onDelete: "set null",
    }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("customer_notes_customer_id_idx").on(table.customerId),
    index("customer_notes_staff_id_idx").on(table.staffId),
    index("customer_notes_created_at_idx").on(table.createdAt),
  ],
);

export const customersRelations = relations(customers, ({ many }) => ({
  addresses: many(customerAddresses),
  notes: many(customerNotes),
  orders: many(orders),
}));

export const customerAddressesRelations = relations(
  customerAddresses,
  ({ one }) => ({
    customer: one(customers, {
      fields: [customerAddresses.customerId],
      references: [customers.id],
    }),
  }),
);

export const customerNotesRelations = relations(customerNotes, ({ one }) => ({
  customer: one(customers, {
    fields: [customerNotes.customerId],
    references: [customers.id],
  }),
  staff: one(user, {
    fields: [customerNotes.staffId],
    references: [user.id],
  }),
}));

export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;
export type CustomerAddress = typeof customerAddresses.$inferSelect;
export type NewCustomerAddress = typeof customerAddresses.$inferInsert;
export type CustomerNote = typeof customerNotes.$inferSelect;
export type NewCustomerNote = typeof customerNotes.$inferInsert;

export const discounts = pgTable(
  "discounts",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    title: text("title").notNull(),
    code: text("code"),
    isAutomatic: boolean("is_automatic").default(false).notNull(),
    type: discountTypeEnum("type").notNull(),
    value: numeric("value", { precision: 12, scale: 2 })
      .default("0.00")
      .notNull(),
    appliesTo: discountAppliesToEnum("applies_to")
      .default("all_products")
      .notNull(),
    targetIds: text("target_ids")
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    minRequirementType: discountMinRequirementEnum("min_requirement_type")
      .default("none")
      .notNull(),
    minRequirementValue: numeric("min_requirement_value", {
      precision: 12,
      scale: 2,
    }).default("0.00"),
    usageLimitTotal: integer("usage_limit_total"),
    usageLimitPerCustomer: integer("usage_limit_per_customer"),
    isActive: boolean("is_active").default(true).notNull(),
    startDate: timestamp("start_date", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    endDate: timestamp("end_date", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "discounts_code_xor_automatic",
      sql`(${table.isAutomatic} and ${table.code} is null) or (not ${table.isAutomatic} and ${table.code} is not null)`,
    ),
    uniqueIndex("discounts_code_lower_unique").on(sql`lower(${table.code})`),
    index("discounts_is_active_idx").on(table.isActive),
    index("discounts_is_automatic_idx").on(table.isAutomatic),
    index("discounts_start_date_idx").on(table.startDate),
    index("discounts_end_date_idx").on(table.endDate),
  ],
);

export const discountUsageRecords = pgTable(
  "discount_usage_records",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    discountId: uuid("discount_id")
      .notNull()
      .references(() => discounts.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    customerEmail: text("customer_email"),
    orderId: uuid("order_id"),
    amountSubtotal: numeric("amount_subtotal", {
      precision: 12,
      scale: 2,
    }).notNull(),
    amountDiscounted: numeric("amount_discounted", {
      precision: 12,
      scale: 2,
    }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("discount_usage_discount_id_idx").on(table.discountId),
    index("discount_usage_discount_id_created_at_idx").on(
      table.discountId,
      table.createdAt.desc(),
    ),
    index("discount_usage_discount_customer_idx").on(
      table.discountId,
      table.customerId,
    ),
    index("discount_usage_customer_id_idx").on(table.customerId),
    index("discount_usage_customer_email_idx").on(table.customerEmail),
    index("discount_usage_order_id_idx").on(table.orderId),
  ],
);

export const discountsRelations = relations(discounts, ({ many }) => ({
  usageRecords: many(discountUsageRecords),
}));

export const discountUsageRecordsRelations = relations(
  discountUsageRecords,
  ({ one }) => ({
    discount: one(discounts, {
      fields: [discountUsageRecords.discountId],
      references: [discounts.id],
    }),
    customer: one(customers, {
      fields: [discountUsageRecords.customerId],
      references: [customers.id],
    }),
  }),
);

export type Discount = typeof discounts.$inferSelect;
export type NewDiscount = typeof discounts.$inferInsert;
export type DiscountUsageRecord = typeof discountUsageRecords.$inferSelect;
export type NewDiscountUsageRecord = typeof discountUsageRecords.$inferInsert;

export const orders = pgTable(
  "orders",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    orderNumber: text("order_number")
      .default(sql`'#' || nextval('order_number_seq')`)
      .notNull(),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone"),
    customerEmail: text("customer_email"),
    status: orderStatusEnum("status").default("open").notNull(),
    financialStatus: orderFinancialStatusEnum("financial_status")
      .default("pending")
      .notNull(),
    fulfillmentStatus: orderFulfillmentStatusEnum("fulfillment_status")
      .default("unfulfilled")
      .notNull(),
    currency: text("currency").default("VND").notNull(),
    subtotalPrice: numeric("subtotal_price", {
      precision: 12,
      scale: 2,
    }).notNull(),
    totalDiscounts: numeric("total_discounts", {
      precision: 12,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalTax: numeric("total_tax", {
      precision: 12,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalShipping: numeric("total_shipping", {
      precision: 12,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    totalPrice: numeric("total_price", {
      precision: 12,
      scale: 2,
    }).notNull(),
    paymentMethod: orderPaymentMethodEnum("payment_method").notNull(),
    discountCode: text("discount_code"),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    utmCampaign: text("utm_campaign"),
    notes: text("notes"),
    shippingAddress: text("shipping_address").notNull(),
    billingAddress: text("billing_address"),
    cancelReason: text("cancel_reason"),
    cancelledAt: timestamp("cancelled_at", {
      withTimezone: true,
      mode: "date",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("orders_order_number_unique").on(table.orderNumber),
    check("orders_total_price_non_negative", sql`${table.totalPrice} >= 0`),
    check(
      "orders_subtotal_price_non_negative",
      sql`${table.subtotalPrice} >= 0`,
    ),
    check(
      "orders_shipping_address_not_empty",
      sql`length(btrim(${table.shippingAddress})) > 0`,
    ),
    index("orders_customer_id_created_at_idx").on(
      table.customerId,
      table.createdAt.desc(),
    ),
    index("orders_status_created_at_idx").on(
      table.status,
      table.createdAt.desc(),
    ),
    index("orders_status_fulfillment_created_at_idx").on(
      table.status,
      table.fulfillmentStatus,
      table.createdAt.desc(),
    ),
    index("orders_financial_status_idx").on(table.financialStatus),
    index("orders_fulfillment_status_idx").on(table.fulfillmentStatus),
    index("orders_campaign_id_idx").on(table.campaignId),
    index("orders_utm_campaign_idx").on(table.utmCampaign),
    index("orders_created_at_idx").on(table.createdAt),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    productTitle: text("product_title").notNull(),
    variantTitle: text("variant_title"),
    sku: text("sku").notNull(),
    quantity: integer("quantity").notNull(),
    fulfilledQuantity: integer("fulfilled_quantity").default(0).notNull(),
    unitPrice: numeric("unit_price", {
      precision: 12,
      scale: 2,
    }).notNull(),
    totalDiscount: numeric("total_discount", {
      precision: 12,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("order_items_quantity_positive", sql`${table.quantity} > 0`),
    check(
      "order_items_fulfilled_quantity_range",
      sql`${table.fulfilledQuantity} >= 0 and ${table.fulfilledQuantity} <= ${table.quantity}`,
    ),
    check("order_items_unit_price_non_negative", sql`${table.unitPrice} >= 0`),
    index("order_items_variant_id_idx").on(table.variantId),
    index("order_items_order_id_quantity_idx").on(
      table.orderId,
      table.quantity,
    ),
  ],
);

export const orderFulfillments = pgTable(
  "order_fulfillments",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    locationId: uuid("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "restrict" }),
    trackingCompany: text("tracking_company").notNull(),
    trackingNumber: text("tracking_number").notNull(),
    status: orderFulfillmentRecordStatusEnum("status")
      .default("success")
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("order_fulfillments_order_id_idx").on(table.orderId),
    index("order_fulfillments_location_id_idx").on(table.locationId),
    index("order_fulfillments_tracking_number_idx").on(table.trackingNumber),
  ],
);

export const orderFulfillmentItems = pgTable(
  "order_fulfillment_items",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    fulfillmentId: uuid("fulfillment_id")
      .notNull()
      .references(() => orderFulfillments.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "order_fulfillment_items_quantity_positive",
      sql`${table.quantity} > 0`,
    ),
    index("order_fulfillment_items_fulfillment_id_idx").on(table.fulfillmentId),
    index("order_fulfillment_items_order_item_id_idx").on(table.orderItemId),
  ],
);

export const orderRefunds = pgTable(
  "order_refunds",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    staffId: uuid("staff_id").references(() => user.id, {
      onDelete: "set null",
    }),
    amount: numeric("amount", {
      precision: 12,
      scale: 2,
    }).notNull(),
    reason: text("reason"),
    restocked: boolean("restocked").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check("order_refunds_amount_positive", sql`${table.amount} > 0`),
    index("order_refunds_order_id_idx").on(table.orderId),
    index("order_refunds_staff_id_idx").on(table.staffId),
  ],
);

export const ordersRelations = relations(orders, ({ one, many }) => ({
  customer: one(customers, {
    fields: [orders.customerId],
    references: [customers.id],
  }),
  campaign: one(campaigns, {
    fields: [orders.campaignId],
    references: [campaigns.id],
  }),
  items: many(orderItems),
  fulfillments: many(orderFulfillments),
  refunds: many(orderRefunds),
}));

export const orderItemsRelations = relations(orderItems, ({ one, many }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  variant: one(productVariants, {
    fields: [orderItems.variantId],
    references: [productVariants.id],
  }),
  fulfillmentItems: many(orderFulfillmentItems),
}));

export const orderFulfillmentsRelations = relations(
  orderFulfillments,
  ({ one, many }) => ({
    order: one(orders, {
      fields: [orderFulfillments.orderId],
      references: [orders.id],
    }),
    location: one(locations, {
      fields: [orderFulfillments.locationId],
      references: [locations.id],
    }),
    items: many(orderFulfillmentItems),
  }),
);

export const orderFulfillmentItemsRelations = relations(
  orderFulfillmentItems,
  ({ one }) => ({
    fulfillment: one(orderFulfillments, {
      fields: [orderFulfillmentItems.fulfillmentId],
      references: [orderFulfillments.id],
    }),
    orderItem: one(orderItems, {
      fields: [orderFulfillmentItems.orderItemId],
      references: [orderItems.id],
    }),
  }),
);

export const orderRefundsRelations = relations(orderRefunds, ({ one }) => ({
  order: one(orders, {
    fields: [orderRefunds.orderId],
    references: [orders.id],
  }),
  staff: one(user, {
    fields: [orderRefunds.staffId],
    references: [user.id],
  }),
}));

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;
export type OrderFulfillment = typeof orderFulfillments.$inferSelect;
export type NewOrderFulfillment = typeof orderFulfillments.$inferInsert;
export type OrderFulfillmentItem = typeof orderFulfillmentItems.$inferSelect;
export type NewOrderFulfillmentItem = typeof orderFulfillmentItems.$inferInsert;
export type OrderRefund = typeof orderRefunds.$inferSelect;
export type NewOrderRefund = typeof orderRefunds.$inferInsert;

export const shippingZones = pgTable("shipping_zones", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  name: text("name").notNull(),
  countries: text("countries")
    .array()
    .notNull()
    .default(sql`ARRAY['VN']::text[]`),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const shippingRates = pgTable(
  "shipping_rates",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    zoneId: uuid("zone_id")
      .notNull()
      .references(() => shippingZones.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: shippingRateTypeEnum("type").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    minValue: numeric("min_value", { precision: 12, scale: 2 }),
    maxValue: numeric("max_value", { precision: 12, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("shipping_rates_zone_id_idx").on(table.zoneId),
    check("shipping_rates_price_non_negative", sql`${table.price} >= 0`),
    check(
      "shipping_rates_min_value_non_negative",
      sql`${table.minValue} IS NULL OR ${table.minValue} >= 0`,
    ),
    check(
      "shipping_rates_range_valid",
      sql`${table.minValue} IS NULL OR ${table.maxValue} IS NULL OR ${table.maxValue} >= ${table.minValue}`,
    ),
    check(
      "shipping_rates_flat_no_thresholds",
      sql`${table.type} != 'flat' OR (${table.minValue} IS NULL AND ${table.maxValue} IS NULL)`,
    ),
  ],
);

export const taxRates = pgTable(
  "tax_rates",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    name: text("name").notNull(),
    rate: numeric("rate", { precision: 5, scale: 4 }).notNull(),
    country: varchar("country", { length: 2 }).notNull().default("VN"),
    province: text("province"),
    isCompound: boolean("is_compound").default(false).notNull(),
    isInclusive: boolean("is_inclusive").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("tax_rates_country_province_idx").on(table.country, table.province),
    check(
      "tax_rates_rate_valid_range",
      sql`${table.rate} >= 0 AND ${table.rate} <= 1.0000`,
    ),
  ],
);

export const paymentMethods = pgTable("payment_methods", {
  id: uuid("id")
    .default(sql`pg_catalog.gen_random_uuid()`)
    .primaryKey(),
  provider: paymentProviderEnum("provider").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  isEnabled: boolean("is_enabled").default(false).notNull(),
  settingsJson: jsonb("settings_json")
    .default(sql`'{}'::jsonb`)
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const shippingZonesRelations = relations(shippingZones, ({ many }) => ({
  rates: many(shippingRates),
}));

export const shippingRatesRelations = relations(shippingRates, ({ one }) => ({
  zone: one(shippingZones, {
    fields: [shippingRates.zoneId],
    references: [shippingZones.id],
  }),
}));

export type ShippingZone = typeof shippingZones.$inferSelect;
export type NewShippingZone = typeof shippingZones.$inferInsert;
export type ShippingRate = typeof shippingRates.$inferSelect;
export type NewShippingRate = typeof shippingRates.$inferInsert;
export type TaxRate = typeof taxRates.$inferSelect;
export type NewTaxRate = typeof taxRates.$inferInsert;
export type PaymentMethod = typeof paymentMethods.$inferSelect;
export type NewPaymentMethod = typeof paymentMethods.$inferInsert;

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    status: campaignStatusEnum("status").default("draft").notNull(),
    startsAt: timestamp("starts_at", {
      withTimezone: true,
      mode: "date",
    }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }),
    budget: numeric("budget", { precision: 12, scale: 2 }),
    utmSource: text("utm_source").default("shop_admin").notNull(),
    utmCampaign: text("utm_campaign"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "campaigns_budget_non_negative",
      sql`${table.budget} is null or ${table.budget} >= 0`,
    ),
    check(
      "campaigns_date_range_valid",
      sql`${table.endsAt} is null or ${table.endsAt} >= ${table.startsAt}`,
    ),
    index("campaigns_status_idx").on(table.status),
    index("campaigns_starts_at_idx").on(table.startsAt),
    index("campaigns_created_at_idx").on(table.createdAt),
  ],
);

export const campaignBanners = pgTable(
  "campaign_banners",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    desktopImageUrl: text("desktop_image_url").notNull(),
    mobileImageUrl: text("mobile_image_url"),
    targetUrl: text("target_url").notNull(),
    placement: bannerPlacementEnum("placement").notNull(),
    position: integer("position").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "campaign_banners_date_range_valid",
      sql`${table.endsAt} is null or ${table.startsAt} is null or ${table.endsAt} >= ${table.startsAt}`,
    ),
    check(
      "campaign_banners_position_non_negative",
      sql`${table.position} >= 0`,
    ),
    index("campaign_banners_campaign_id_idx").on(table.campaignId),
    index("campaign_banners_placement_idx").on(table.placement),
    index("campaign_banners_is_active_idx").on(table.isActive),
    index("campaign_banners_position_idx").on(table.position),
  ],
);

export const campaignsRelations = relations(campaigns, ({ many }) => ({
  banners: many(campaignBanners),
  orders: many(orders),
}));

export const campaignBannersRelations = relations(
  campaignBanners,
  ({ one }) => ({
    campaign: one(campaigns, {
      fields: [campaignBanners.campaignId],
      references: [campaigns.id],
    }),
  }),
);

export type Campaign = typeof campaigns.$inferSelect;
export type NewCampaign = typeof campaigns.$inferInsert;
export type CampaignBanner = typeof campaignBanners.$inferSelect;
export type NewCampaignBanner = typeof campaignBanners.$inferInsert;
export type CampaignStatus = (typeof campaignStatusEnum.enumValues)[number];
export type BannerPlacement = (typeof bannerPlacementEnum.enumValues)[number];

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id")
      .default(sql`pg_catalog.gen_random_uuid()`)
      .primaryKey(),
    occurredAt: timestamp("occurred_at", { withTimezone: true, mode: "date" })
      .defaultNow()
      .notNull(),
    staffId: uuid("staff_id"),
    actorName: text("actor_name").notNull(),
    actorEmail: text("actor_email"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    oldValues: jsonb("old_values"),
    newValues: jsonb("new_values"),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (table) => [
    index("audit_logs_occurred_at_idx").on(table.occurredAt.desc()),
    index("audit_logs_entity_type_entity_id_idx").on(
      table.entityType,
      table.entityId,
    ),
    index("audit_logs_staff_id_idx").on(table.staffId),
    index("audit_logs_action_idx").on(table.action),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;
