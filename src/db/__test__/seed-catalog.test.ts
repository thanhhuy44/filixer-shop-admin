import { describe, expect, it } from "vitest";

import {
  AO_DAI_CATALOG,
  AO_DAI_COLLECTION,
  COLOR_CODE_MAP,
  VERIFIED_PLACEHOLDER_IMAGES,
} from "@/db/seed-catalog.ts";
import {
  extractProductColors,
  isColorOption,
} from "@/orpc/router/storefront.ts";

describe("seed-catalog specifications & invariants (TASK-12.7 / S-7)", () => {
  it("defines exactly 3 representative Áo Dài products with active status prerequisites", () => {
    expect(AO_DAI_CATALOG).toHaveLength(3);

    const slugs = AO_DAI_CATALOG.map((p) => p.slug);
    expect(slugs).toEqual([
      "ao-dai-truyen-thong",
      "ao-dai-cach-tan",
      "ao-dai-gam",
    ]);

    const titles = AO_DAI_CATALOG.map((p) => p.title);
    expect(titles).toEqual([
      "Áo Dài Truyền Thống",
      "Áo Dài Cách Tân",
      "Áo Dài Gấm",
    ]);
  });

  it("enforces canonical option dimensions 'Màu sắc' and 'Kích cỡ' for all products", () => {
    for (const prod of AO_DAI_CATALOG) {
      expect(prod.options).toHaveLength(2);

      const colorOpt = prod.options.find((o) => o.name === "Màu sắc");
      expect(colorOpt).toBeDefined();
      expect(colorOpt!.position).toBe(0);
      expect(colorOpt!.values).toEqual(["Đỏ nhung", "Xanh ngọc", "Trắng sen"]);

      const sizeOpt = prod.options.find((o) => o.name === "Kích cỡ");
      expect(sizeOpt).toBeDefined();
      expect(sizeOpt!.position).toBe(1);
      expect(sizeOpt!.values).toEqual(["S", "M", "L", "XL"]);
    }
  });

  it("ensures extractProductColors detects 'Màu sắc' and yields swatches in canonical order", () => {
    for (const prod of AO_DAI_CATALOG) {
      expect(isColorOption("Màu sắc")).toBe(true);

      const formattedOptions = prod.options.map((opt) => ({
        name: opt.name,
        position: opt.position,
        values: opt.values.map((v, idx) => ({ value: v, position: idx })),
      }));

      const swatches = extractProductColors(formattedOptions);
      expect(swatches).toEqual(["Đỏ nhung", "Xanh ngọc", "Trắng sen"]);
    }
  });

  it("ensures all 36 generated SKUs across the catalog are globally unique and case-insensitive unique", () => {
    const allSkus: string[] = [];

    for (const prod of AO_DAI_CATALOG) {
      const colorOpt = prod.options.find((o) => o.name === "Màu sắc")!;
      const sizeOpt = prod.options.find((o) => o.name === "Kích cỡ")!;

      for (const color of colorOpt.values) {
        const colorCode = COLOR_CODE_MAP[color];
        expect(colorCode).toBeDefined();

        for (const size of sizeOpt.values) {
          const sku = `${prod.skuPrefix}-${colorCode}-${size}`;
          allSkus.push(sku);
        }
      }
    }

    expect(allSkus).toHaveLength(36); // 3 products * 3 colors * 4 sizes

    const uniqueSkus = new Set(allSkus);
    expect(uniqueSkus.size).toBe(36);

    const lowerSkus = new Set(allSkus.map((s) => s.toLowerCase()));
    expect(lowerSkus.size).toBe(36);
  });

  it("ensures each product has distinct media items including primary thumbnail and hover image", () => {
    for (const prod of AO_DAI_CATALOG) {
      expect(prod.media.length).toBeGreaterThanOrEqual(2);

      const positions = prod.media.map((m) => m.position);
      expect(positions[0]).toBe(0);
      expect(positions[1]).toBe(1);

      // Verify all URLs are valid HTTPS URLs
      for (const media of prod.media) {
        expect(media.url.startsWith("https://")).toBe(true);
        expect(media.altText.length).toBeGreaterThan(0);
      }
    }
  });

  it("ensures collection definition correctly references all 3 products with valid image URL", () => {
    expect(AO_DAI_COLLECTION.slug).toBe("ao-dai-tet");
    expect(AO_DAI_COLLECTION.title).toBe("Bộ Sưu Tập Áo Dài Tết");
    expect(AO_DAI_COLLECTION.productSlugs).toEqual([
      "ao-dai-truyen-thong",
      "ao-dai-cach-tan",
      "ao-dai-gam",
    ]);
    expect(AO_DAI_COLLECTION.imageUrl.startsWith("https://")).toBe(true);
  });

  it("ensures verified placeholder image map has all required assets", () => {
    expect(VERIFIED_PLACEHOLDER_IMAGES.truyenThongMain).toContain(
      "picsum.photos",
    );
    expect(VERIFIED_PLACEHOLDER_IMAGES.cachTanMain).toContain("picsum.photos");
    expect(VERIFIED_PLACEHOLDER_IMAGES.gamMain).toContain("picsum.photos");
    expect(VERIFIED_PLACEHOLDER_IMAGES.collectionBanner).toContain(
      "picsum.photos",
    );
  });
});
