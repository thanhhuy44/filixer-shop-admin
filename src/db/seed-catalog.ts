import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import type * as schema from "@/db/schema.ts";
import {
  collectionProducts,
  collections,
  inventoryAdjustments,
  inventoryLevels,
  productMedia,
  productOptions,
  productOptionValues,
  products,
  productVariantOptionValues,
  productVariants,
} from "@/db/schema.ts";

export interface SeedProductPricing {
  price: string;
  compareAtPrice: string;
  costPrice: string;
}

export interface SeedProductDef {
  title: string;
  slug: string;
  description: string;
  vendor: string;
  productType: string;
  tags: string[];
  options: Array<{
    name: string;
    position: number;
    values: string[];
  }>;
  pricesByColor: Record<string, SeedProductPricing>;
  skuPrefix: string;
  media: Array<{
    url: string;
    altText: string;
    position: number;
  }>;
}

export interface SeedCollectionDef {
  title: string;
  slug: string;
  description: string;
  imageUrl: string;
  productSlugs: string[];
}

export const COLOR_CODE_MAP: Record<string, string> = {
  "Đỏ nhung": "DN",
  "Xanh ngọc": "XN",
  "Trắng sen": "TS",
};

/**
 * Public placeholder images verified via web_fetch (MIME image/jpeg).
 * Note: These are shared placeholder images for staging storefront testing,
 * not real proprietary Áo Dài photographs.
 */
export const VERIFIED_PLACEHOLDER_IMAGES = {
  truyenThongMain: "https://picsum.photos/seed/aodai-truyen-thong/800/1000",
  cachTanMain: "https://picsum.photos/seed/aodai-cach-tan/800/1000",
  gamMain: "https://picsum.photos/seed/aodai-gam/800/1000",
  redVariant: "https://picsum.photos/seed/aodai-red/800/1000",
  blueVariant: "https://picsum.photos/seed/aodai-blue/800/1000",
  whiteVariant: "https://picsum.photos/seed/aodai-white/800/1000",
  detailHover: "https://picsum.photos/seed/aodai/800/1000",
  collectionBanner: "https://picsum.photos/seed/aodai-collection/1200/600",
} as const;

export const AO_DAI_CATALOG: SeedProductDef[] = [
  {
    title: "Áo Dài Truyền Thống",
    slug: "ao-dai-truyen-thong",
    description:
      "Áo dài truyền thống Việt Nam may từ lụa tơ tằm thượng hạng, dáng áo chuẩn mực 4 tà thướt tha mềm mại, tôn vinh nét đẹp thanh tao quý phái.",
    vendor: "Nàng Thơ Áo Dài",
    productType: "Áo Dài",
    tags: ["áo dài", "truyền thống", "lụa tơ tằm", "tết", "nàng thơ"],
    skuPrefix: "ADTT",
    options: [
      {
        name: "Màu sắc",
        position: 0,
        values: ["Đỏ nhung", "Xanh ngọc", "Trắng sen"],
      },
      {
        name: "Kích cỡ",
        position: 1,
        values: ["S", "M", "L", "XL"],
      },
    ],
    pricesByColor: {
      "Đỏ nhung": {
        price: "850000.00",
        compareAtPrice: "1050000.00",
        costPrice: "450000.00",
      },
      "Xanh ngọc": {
        price: "890000.00",
        compareAtPrice: "1100000.00",
        costPrice: "480000.00",
      },
      "Trắng sen": {
        price: "820000.00",
        compareAtPrice: "990000.00",
        costPrice: "430000.00",
      },
    },
    media: [
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.truyenThongMain,
        altText: "Áo Dài Truyền Thống - Mặt trước",
        position: 0,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.redVariant,
        altText: "Áo Dài Truyền Thống - Sắc đỏ nhung",
        position: 1,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.blueVariant,
        altText: "Áo Dài Truyền Thống - Sắc xanh ngọc",
        position: 2,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.whiteVariant,
        altText: "Áo Dài Truyền Thống - Sắc trắng sen",
        position: 3,
      },
    ],
  },
  {
    title: "Áo Dài Cách Tân",
    slug: "ao-dai-cach-tan",
    description:
      "Áo dài cách tân thiết kế hiện đại phom suông trẻ trung, phối tay lửng tà ngắn tiện dụng, chất liệu linen pha lụa thoáng mát cho ngày dạo phố du xuân.",
    vendor: "Nàng Thơ Áo Dài",
    productType: "Áo Dài",
    tags: ["áo dài", "cách tân", "hiện đại", "dạo phố", "xuân 2026"],
    skuPrefix: "ADCT",
    options: [
      {
        name: "Màu sắc",
        position: 0,
        values: ["Đỏ nhung", "Xanh ngọc", "Trắng sen"],
      },
      {
        name: "Kích cỡ",
        position: 1,
        values: ["S", "M", "L", "XL"],
      },
    ],
    pricesByColor: {
      "Đỏ nhung": {
        price: "650000.00",
        compareAtPrice: "790000.00",
        costPrice: "350000.00",
      },
      "Xanh ngọc": {
        price: "680000.00",
        compareAtPrice: "820000.00",
        costPrice: "370000.00",
      },
      "Trắng sen": {
        price: "620000.00",
        compareAtPrice: "750000.00",
        costPrice: "330000.00",
      },
    },
    media: [
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.cachTanMain,
        altText: "Áo Dài Cách Tân - Phom dáng hiện đại",
        position: 0,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.detailHover,
        altText: "Áo Dài Cách Tân - Chi tiết tà áo",
        position: 1,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.redVariant,
        altText: "Áo Dài Cách Tân - Phối đỏ dạo phố",
        position: 2,
      },
    ],
  },
  {
    title: "Áo Dài Gấm",
    slug: "ao-dai-gam",
    description:
      "Áo dài gấm dệt hoa văn chìm tinh xảo quý phái, chất liệu gấm thượng uyển đứng phom sang trọng, điểm nhấn hoàn hảo cho ngày cưới hỏi và lễ tết trang trọng.",
    vendor: "Nàng Thơ Áo Dài",
    productType: "Áo Dài",
    tags: ["áo dài", "gấm", "hoàng gia", "sang trọng", "lễ cưới"],
    skuPrefix: "ADG",
    options: [
      {
        name: "Màu sắc",
        position: 0,
        values: ["Đỏ nhung", "Xanh ngọc", "Trắng sen"],
      },
      {
        name: "Kích cỡ",
        position: 1,
        values: ["S", "M", "L", "XL"],
      },
    ],
    pricesByColor: {
      "Đỏ nhung": {
        price: "1250000.00",
        compareAtPrice: "1500000.00",
        costPrice: "700000.00",
      },
      "Xanh ngọc": {
        price: "1320000.00",
        compareAtPrice: "1600000.00",
        costPrice: "750000.00",
      },
      "Trắng sen": {
        price: "1190000.00",
        compareAtPrice: "1450000.00",
        costPrice: "650000.00",
      },
    },
    media: [
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.gamMain,
        altText: "Áo Dài Gấm - Hoa văn dệt nổi",
        position: 0,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.truyenThongMain,
        altText: "Áo Dài Gấm - Toàn cảnh",
        position: 1,
      },
      {
        url: VERIFIED_PLACEHOLDER_IMAGES.whiteVariant,
        altText: "Áo Dài Gấm - Tông trắng trang nhã",
        position: 2,
      },
    ],
  },
];

export const AO_DAI_COLLECTION: SeedCollectionDef = {
  title: "Bộ Sưu Tập Áo Dài Tết",
  slug: "ao-dai-tet",
  description:
    "Tuyển tập những thiết kế áo dài đặc sắc nhất chào đón Tết Bính Ngọ 2026, giao thoa giữa nét đẹp truyền thống và phong cách tân thời.",
  imageUrl: VERIFIED_PLACEHOLDER_IMAGES.collectionBanner,
  productSlugs: ["ao-dai-truyen-thong", "ao-dai-cach-tan", "ao-dai-gam"],
};

export interface SeedCatalogResult {
  seededProducts: number;
  seededVariants: number;
  seededCollection: boolean;
}

/**
 * Idempotently seeds Vietnamese Áo Dài catalog with options, variants,
 * junction table records, media URLs, inventory stock, and manual collection.
 */
export const seedAoDaiCatalog = async (
  database: NodePgDatabase<typeof schema>,
  params: {
    locationId: string;
    staffId?: string;
  },
): Promise<SeedCatalogResult> => {
  let seededProducts = 0;
  let seededVariants = 0;

  for (const prodDef of AO_DAI_CATALOG) {
    // 1. Ensure product exists by slug
    let product = await database.query.products.findFirst({
      where: eq(products.slug, prodDef.slug),
    });

    if (!product) {
      const [newProduct] = await database
        .insert(products)
        .values({
          title: prodDef.title,
          slug: prodDef.slug,
          description: prodDef.description,
          vendor: prodDef.vendor,
          productType: prodDef.productType,
          tags: prodDef.tags,
          status: "active",
        })
        .returning();
      product = newProduct;
      console.log(
        `[seed] Created product: "${product.title}" (${product.slug})`,
      );
    } else {
      console.log(
        `[seed] Existing product confirmed: "${product.title}" (${product.slug})`,
      );
    }
    seededProducts++;

    // 2. Ensure options and option values exist
    const optionValueIds: Record<string, Record<string, string>> = {};

    for (const optDef of prodDef.options) {
      optionValueIds[optDef.name] = {};

      let option = await database.query.productOptions.findFirst({
        where: and(
          eq(productOptions.productId, product.id),
          eq(productOptions.name, optDef.name),
        ),
      });

      if (!option) {
        const [newOption] = await database
          .insert(productOptions)
          .values({
            productId: product.id,
            name: optDef.name,
            position: optDef.position,
          })
          .returning();
        option = newOption;
      }

      for (let i = 0; i < optDef.values.length; i++) {
        const valStr = optDef.values[i];
        let optVal = await database.query.productOptionValues.findFirst({
          where: and(
            eq(productOptionValues.optionId, option.id),
            eq(productOptionValues.value, valStr),
          ),
        });

        if (!optVal) {
          const [newVal] = await database
            .insert(productOptionValues)
            .values({
              optionId: option.id,
              value: valStr,
              position: i,
            })
            .returning();
          optVal = newVal;
        }

        optionValueIds[optDef.name][valStr] = optVal.id;
      }
    }

    // 3. Ensure variants and variant-option-values junction exist
    const colorOption = prodDef.options.find((o) => o.name === "Màu sắc");
    const sizeOption = prodDef.options.find((o) => o.name === "Kích cỡ");

    if (colorOption && sizeOption) {
      for (const color of colorOption.values) {
        const colorCode = COLOR_CODE_MAP[color] ?? "COL";
        const pricing = prodDef.pricesByColor[color] ?? {
          price: "850000.00",
          compareAtPrice: "1050000.00",
          costPrice: "450000.00",
        };

        for (const size of sizeOption.values) {
          const variantTitle = `${color} / ${size}`;
          const sku = `${prodDef.skuPrefix}-${colorCode}-${size}`;

          let variant = await database.query.productVariants.findFirst({
            where: and(
              eq(productVariants.productId, product.id),
              eq(productVariants.sku, sku),
            ),
          });

          if (!variant) {
            const [newVariant] = await database
              .insert(productVariants)
              .values({
                productId: product.id,
                title: variantTitle,
                sku,
                price: pricing.price,
                compareAtPrice: pricing.compareAtPrice,
                costPrice: pricing.costPrice,
                weight: "0.45",
              })
              .returning();
            variant = newVariant;
          }
          seededVariants++;

          // 4. Link variant with option values
          const colorValId = optionValueIds["Màu sắc"][color];
          const sizeValId = optionValueIds["Kích cỡ"][size];

          if (colorValId && sizeValId) {
            await database
              .insert(productVariantOptionValues)
              .values([
                { variantId: variant.id, optionValueId: colorValId },
                { variantId: variant.id, optionValueId: sizeValId },
              ])
              .onConflictDoNothing();
          }

          // 5. Ensure positive stock inventory level
          const existingLevel = await database.query.inventoryLevels.findFirst({
            where: and(
              eq(inventoryLevels.variantId, variant.id),
              eq(inventoryLevels.locationId, params.locationId),
            ),
          });

          if (!existingLevel) {
            const initialQty = 25;
            await database
              .insert(inventoryLevels)
              .values({
                variantId: variant.id,
                locationId: params.locationId,
                quantity: initialQty,
              })
              .onConflictDoNothing();

            await database.insert(inventoryAdjustments).values({
              variantId: variant.id,
              locationId: params.locationId,
              staffId: params.staffId ?? null,
              delta: initialQty,
              reason: "received",
              note: "Seed catalog initial stock",
              previousQuantity: 0,
              newQuantity: initialQty,
            });
          }
        }
      }
    }

    // 6. Ensure media entries exist
    for (const mediaItem of prodDef.media) {
      const existingMedia = await database.query.productMedia.findFirst({
        where: and(
          eq(productMedia.productId, product.id),
          eq(productMedia.url, mediaItem.url),
        ),
      });

      if (!existingMedia) {
        await database.insert(productMedia).values({
          productId: product.id,
          url: mediaItem.url,
          altText: mediaItem.altText,
          position: mediaItem.position,
          mediaType: "image",
        });
      }
    }
  }

  // 7. Ensure collection exists and links seeded products
  let collection = await database.query.collections.findFirst({
    where: eq(collections.slug, AO_DAI_COLLECTION.slug),
  });

  if (!collection) {
    const [newCol] = await database
      .insert(collections)
      .values({
        title: AO_DAI_COLLECTION.title,
        slug: AO_DAI_COLLECTION.slug,
        description: AO_DAI_COLLECTION.description,
        imageUrl: AO_DAI_COLLECTION.imageUrl,
        type: "manual",
        isPublished: true,
      })
      .returning();
    collection = newCol;
    console.log(
      `[seed] Created collection: "${collection.title}" (${collection.slug})`,
    );
  } else {
    console.log(
      `[seed] Existing collection confirmed: "${collection.title}" (${collection.slug})`,
    );
  }

  for (let pos = 0; pos < AO_DAI_COLLECTION.productSlugs.length; pos++) {
    const slug = AO_DAI_COLLECTION.productSlugs[pos];
    const linkedProd = await database.query.products.findFirst({
      where: eq(products.slug, slug),
    });

    if (linkedProd) {
      await database
        .insert(collectionProducts)
        .values({
          collectionId: collection.id,
          productId: linkedProd.id,
          position: pos,
        })
        .onConflictDoNothing();
    }
  }

  return {
    seededProducts,
    seededVariants,
    seededCollection: true,
  };
};
