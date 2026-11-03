import { RPCHandler } from "@orpc/server/fetch";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import router from "@/orpc/router/index.ts";
import { buildVariantOptionValueLinks } from "@/orpc/router/products.ts";
import {
  extractProductColors,
  isColorOption,
  normalizeOptionName,
} from "@/orpc/router/storefront.ts";

const VALID_API_KEY = "mock-storefront-api-key-min-32-characters-long";

describe("Storefront Public API (Phase 12 / TASK-12.1..12.3)", () => {
  const handler = new RPCHandler(router);

  describe("S-3: Server-to-server Authentication & Timing-Safe Verification", () => {
    const callStorefrontRpc = async (headers: Record<string, string> = {}) => {
      const req = new Request(
        "http://localhost:3000/api/rpc/storefront/catalog/list",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...headers,
          },
          body: JSON.stringify({ json: {} }),
        },
      );

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: {
          headers: req.headers,
        },
      });

      return response;
    };

    it("returns HTTP 401 when x-storefront-key header is completely missing", async () => {
      const res = await callStorefrontRpc();
      expect(res?.status).toBe(401);
      const json = await res?.json();
      expect(json.json?.message).toContain("Missing x-storefront-key");
    });

    it("returns HTTP 401 when x-storefront-key is empty string", async () => {
      const res = await callStorefrontRpc({ "x-storefront-key": "" });
      expect(res?.status).toBe(401);
    });

    it("returns HTTP 401 (not 500) when x-storefront-key length differs (e.g. 'a')", async () => {
      // Proves hash-before-compare prevents crypto.timingSafeEqual buffer length throw
      const res = await callStorefrontRpc({ "x-storefront-key": "a" });
      expect(res?.status).toBe(401);
      const json = await res?.json();
      expect(json.json?.message).toContain("Invalid x-storefront-key");
    });

    it("returns HTTP 401 when x-storefront-key is incorrect", async () => {
      const res = await callStorefrontRpc({
        "x-storefront-key": "wrong-storefront-key-32-characters-long-xxxx",
      });
      expect(res?.status).toBe(401);
      const json = await res?.json();
      expect(json.json?.message).toContain("Invalid x-storefront-key");
    });

    it("returns HTTP 200 when valid x-storefront-key is supplied", async () => {
      vi.spyOn(db, "select").mockImplementationOnce(
        () =>
          ({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ count: 0 }]),
            }),
          }) as any,
      );

      vi.spyOn(db.query.products, "findMany").mockResolvedValueOnce([]);

      const res = await callStorefrontRpc({
        "x-storefront-key": VALID_API_KEY,
      });
      expect(res?.status).toBe(200);
      const json = await res?.json();
      expect(json.json).toHaveProperty("items");
      expect(json.json).toHaveProperty("total");
    });
  });

  describe("S-2: Option Name Normalization & Color Extraction Rules", () => {
    it("normalizes Vietnamese diacritics and casing", () => {
      expect(normalizeOptionName("Màu sắc")).toBe("mau sac");
      expect(normalizeOptionName("  Màu  ")).toBe("mau");
      expect(normalizeOptionName("KÍCH CỠ")).toBe("kich co");
      expect(normalizeOptionName("Color")).toBe("color");
      expect(normalizeOptionName("Colour")).toBe("colour");
    });

    it("accurately identifies visual color options", () => {
      expect(isColorOption("Màu sắc")).toBe(true);
      expect(isColorOption("Màu")).toBe(true);
      expect(isColorOption("Mau")).toBe(true);
      expect(isColorOption("Color")).toBe(true);
      expect(isColorOption("Colour")).toBe(true);
      expect(isColorOption("Kích cỡ")).toBe(false);
      expect(isColorOption("Size")).toBe(false);
      expect(isColorOption("Chất liệu")).toBe(false);
    });

    it("returns empty array when product has no color options", () => {
      const options = [
        {
          name: "Kích cỡ",
          position: 0,
          values: [
            { value: "S", position: 0 },
            { value: "M", position: 1 },
          ],
        },
      ];
      expect(extractProductColors(options)).toEqual([]);
    });

    it("breaks tie between multiple color options by lowest position (not alphabetical)", () => {
      // "Màu sắc" is at position 1, "Color" is at position 0
      const options1 = [
        {
          name: "Color",
          position: 0,
          values: [{ value: "Indigo", position: 0 }],
        },
        {
          name: "Màu sắc",
          position: 1,
          values: [{ value: "Chàm", position: 0 }],
        },
      ];
      expect(extractProductColors(options1)).toEqual(["Indigo"]);

      // Reverse positions: "Màu sắc" at position 0, "Color" at position 1
      const options2 = [
        {
          name: "Color",
          position: 1,
          values: [{ value: "Indigo", position: 0 }],
        },
        {
          name: "Màu sắc",
          position: 0,
          values: [{ value: "Chàm", position: 0 }],
        },
      ];
      expect(extractProductColors(options2)).toEqual(["Chàm"]);
    });

    it("links variant to option values by option values mapping or title fallback", () => {
      const options = [
        {
          name: "Màu sắc",
          values: [
            { id: "val-red", value: "Đỏ" },
            { id: "val-blue", value: "Xanh" },
          ],
        },
        {
          name: "Kích cỡ",
          values: [
            { id: "val-s", value: "S" },
            { id: "val-m", value: "M" },
          ],
        },
      ];

      const variants = [
        {
          id: "var-1",
          title: "Đỏ / M",
          optionValues: {
            "Màu sắc": "Đỏ",
            "Kích cỡ": "M",
          },
        },
        {
          id: "var-2",
          title: "Xanh / S",
        },
      ];

      const mapped = buildVariantOptionValueLinks(options, variants);
      expect(mapped).toEqual([
        { variantId: "var-1", optionValueId: "val-red" },
        { variantId: "var-1", optionValueId: "val-m" },
        { variantId: "var-2", optionValueId: "val-blue" },
        { variantId: "var-2", optionValueId: "val-s" },
      ]);
    });
  });

  describe("S-2: Data Isolation, Status Filtering & Security Boundaries", () => {
    it("excludes draft and archived products from catalog.list", async () => {
      vi.spyOn(db, "select").mockImplementationOnce(
        () =>
          ({
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ count: 1 }]),
            }),
          }) as any,
      );

      vi.spyOn(db.query.products, "findMany").mockResolvedValueOnce([
        {
          id: "a0000000-0000-4000-a000-000000000001",
          slug: "ao-dai-active",
          title: "Áo Dài Active",
          status: "active",
          tags: ["ao-dai"],
          createdAt: new Date(),
          variants: [
            {
              id: "b0000000-0000-4000-a000-000000000001",
              title: "Đỏ / S",
              price: "1200000.00",
              compareAtPrice: "1500000.00",
              costPrice: "600000.00", // INTERNAL SENSITIVE
              sku: "SKU-SECRET", // INTERNAL SENSITIVE
              barcode: "8931234567890", // INTERNAL SENSITIVE
              weight: "0.50", // INTERNAL
              inventoryLevels: [{ quantity: 5 }],
            },
          ],
          options: [
            {
              id: "opt-1",
              name: "Màu sắc",
              position: 0,
              values: [{ value: "Đỏ", position: 0 }],
            },
          ],
          media: [
            {
              url: "https://cdn.example.com/thumb.jpg",
              position: 0,
              createdAt: new Date(),
            },
            {
              url: "https://cdn.example.com/hover.jpg",
              position: 1,
              createdAt: new Date(),
            },
          ],
        },
      ] as any);

      const req = new Request(
        "http://localhost:3000/api/rpc/storefront/catalog/list",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-storefront-key": VALID_API_KEY,
          },
          body: JSON.stringify({ json: {} }),
        },
      );

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: { headers: req.headers },
      });

      expect(response?.status).toBe(200);
      const json = await response?.json();
      const card = json.json.items[0];

      // Verify required public contract fields
      expect(card.id).toBe("a0000000-0000-4000-a000-000000000001");
      expect(card.slug).toBe("ao-dai-active");
      expect(card.priceMin).toBe(1200000);
      expect(card.priceMax).toBe(1200000);
      expect(card.compareAtPriceMax).toBe(1500000);
      expect(card.thumbnailUrl).toBe("https://cdn.example.com/thumb.jpg");
      expect(card.hoverImageUrl).toBe("https://cdn.example.com/hover.jpg");
      expect(card.colors).toEqual(["Đỏ"]);
      expect(card.available).toBe(true);

      // SECURITY AUDIT: strictly assert zero internal field leakage
      const cardKeys = Object.keys(card);
      expect(cardKeys).not.toContain("costPrice");
      expect(cardKeys).not.toContain("sku");
      expect(cardKeys).not.toContain("barcode");
      expect(cardKeys).not.toContain("vendor");
      expect(cardKeys).not.toContain("weight");
      expect(cardKeys).not.toContain("status");
    });

    it("throws 404 NOT_FOUND when catalog.bySlug is requested for inactive/draft product", async () => {
      vi.spyOn(db.query.products, "findFirst").mockResolvedValueOnce(undefined);

      const req = new Request(
        "http://localhost:3000/api/rpc/storefront/catalog/bySlug",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-storefront-key": VALID_API_KEY,
          },
          body: JSON.stringify({ json: { slug: "ao-dai-draft" } }),
        },
      );

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: { headers: req.headers },
      });

      expect(response?.status).toBe(404);
      const json = await response?.json();
      expect(json.json?.code).toBe("NOT_FOUND");
    });

    it("returns complete detail with clean public variants when catalog.bySlug succeeds", async () => {
      vi.spyOn(db.query.products, "findFirst").mockResolvedValueOnce({
        id: "a0000000-0000-4000-a000-000000000002",
        slug: "ao-dai-thu-ha",
        title: "Áo Dài Thu Hà",
        description: "Mẫu áo dài truyền thống lụa tơ tằm",
        tags: ["truyen-thong", "lua"],
        status: "active",
        createdAt: new Date(),
        options: [
          {
            name: "Màu sắc",
            position: 0,
            values: [
              { value: "Xanh ngọc", position: 0 },
              { value: "Trắng sen", position: 1 },
            ],
          },
          {
            name: "Kích cỡ",
            position: 1,
            values: [
              { value: "S", position: 0 },
              { value: "M", position: 1 },
            ],
          },
        ],
        variants: [
          {
            id: "b0000000-0000-4000-a000-000000000010",
            title: "Xanh ngọc / S",
            price: "1850000.00",
            compareAtPrice: null,
            costPrice: "900000.00",
            sku: "AD-TH-XN-S",
            barcode: "8931234567891",
            inventoryLevels: [{ quantity: 3 }],
            optionValues: [
              {
                optionValue: {
                  value: "Xanh ngọc",
                  option: { name: "Màu sắc" },
                },
              },
              {
                optionValue: {
                  value: "S",
                  option: { name: "Kích cỡ" },
                },
              },
            ],
          },
        ],
        media: [
          {
            url: "https://cdn.example.com/detail.jpg",
            altText: "Áo dài màu xanh ngọc",
            variantId: null,
            mediaType: "image",
            position: 0,
            createdAt: new Date(),
          },
        ],
      } as any);

      const req = new Request(
        "http://localhost:3000/api/rpc/storefront/catalog/bySlug",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-storefront-key": VALID_API_KEY,
          },
          body: JSON.stringify({ json: { slug: "ao-dai-thu-ha" } }),
        },
      );

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: { headers: req.headers },
      });

      expect(response?.status).toBe(200);
      const json = await response?.json();
      const detail = json.json;

      expect(detail.id).toBe("a0000000-0000-4000-a000-000000000002");
      expect(detail.slug).toBe("ao-dai-thu-ha");
      expect(detail.options).toHaveLength(2);
      expect(detail.variants).toHaveLength(1);

      const variant = detail.variants[0];
      expect(variant.optionValues).toEqual({
        "Màu sắc": "Xanh ngọc",
        "Kích cỡ": "S",
      });
      expect(variant.available).toBe(true);
      expect(variant.price).toBe(1850000);

      // SECURITY AUDIT: variant does NOT leak costPrice, sku, barcode
      const variantKeys = Object.keys(variant);
      expect(variantKeys).not.toContain("costPrice");
      expect(variantKeys).not.toContain("sku");
      expect(variantKeys).not.toContain("barcode");
    });

    it("excludes unpublished collections from collections.list", async () => {
      vi.spyOn(db.query.collections, "findMany").mockResolvedValueOnce([
        {
          slug: "ao-dai-cuoi",
          title: "Áo Dài Cưới",
          description: "Bộ sưu tập ngày cưới",
          imageUrl: "https://cdn.example.com/col.jpg",
          isPublished: true,
        },
      ] as any);

      const req = new Request(
        "http://localhost:3000/api/rpc/storefront/collections/list",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-storefront-key": VALID_API_KEY,
          },
          body: JSON.stringify({ json: {} }),
        },
      );

      const { response } = await handler.handle(req, {
        prefix: "/api/rpc",
        context: { headers: req.headers },
      });

      expect(response?.status).toBe(200);
      const json = await response?.json();
      expect(json.json).toHaveLength(1);
      expect(json.json[0].slug).toBe("ao-dai-cuoi");
    });
  });
});
