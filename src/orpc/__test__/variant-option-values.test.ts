import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { backfillVariantOptionValues } from "@/db/backfill-variant-options.ts";
import { db } from "@/db/index.ts";
import { productVariantOptionValues } from "@/db/schema.ts";
import {
  buildVariantOptionValueLinks,
  createProduct,
} from "@/orpc/router/products.ts";

describe("Variant Option Values & Many-to-Many Links (TASK-12.4 / S-4)", () => {
  const options = [
    {
      name: "Màu sắc",
      values: [
        { id: "val-red", value: "Đỏ nhung" },
        { id: "val-green", value: "Xanh ngọc" },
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

  describe("buildVariantOptionValueLinks", () => {
    it("links variant using explicit optionValues map", () => {
      const variants = [
        {
          id: "var-1",
          title: "Đỏ nhung / S",
          optionValues: {
            "Màu sắc": "Đỏ nhung",
            "Kích cỡ": "S",
          },
        },
      ];

      const links = buildVariantOptionValueLinks(options, variants);
      expect(links).toEqual([
        { variantId: "var-1", optionValueId: "val-red" },
        { variantId: "var-1", optionValueId: "val-s" },
      ]);
    });

    it("handles case-insensitivity and whitespace in optionValues map", () => {
      const variants = [
        {
          id: "var-1",
          title: "Custom Title",
          optionValues: {
            "  màu sắc  ": "  đỏ nhung  ",
            "kích cỡ": "s",
          },
        },
      ];

      const links = buildVariantOptionValueLinks(options, variants);
      expect(links).toEqual([
        { variantId: "var-1", optionValueId: "val-red" },
        { variantId: "var-1", optionValueId: "val-s" },
      ]);
    });

    it("falls back to parsing variant title when optionValues is omitted", () => {
      const variants = [
        {
          id: "var-2",
          title: "Xanh ngọc / M",
        },
      ];

      const links = buildVariantOptionValueLinks(options, variants);
      expect(links).toEqual([
        { variantId: "var-2", optionValueId: "val-green" },
        { variantId: "var-2", optionValueId: "val-m" },
      ]);
    });

    it("safely handles Default Title with no options without throwing", () => {
      const links = buildVariantOptionValueLinks(
        [],
        [
          {
            id: "var-default",
            title: "Default Title",
          },
        ],
      );
      expect(links).toEqual([]);
    });

    it("gracefully skips option values that do not match without throwing", () => {
      const variants = [
        {
          id: "var-unknown",
          title: "Màu Lạ / XXL",
        },
      ];

      const links = buildVariantOptionValueLinks(options, variants);
      expect(links).toEqual([]);
    });
  });

  describe("backfillVariantOptionValues idempotency and error tolerance", () => {
    it("runs backfill cleanly and logs unmatched variants without throwing", async () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const mockDb = {
        query: {
          products: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: "prod-1",
                title: "Áo Dài Gấm",
                options: [
                  {
                    name: "Màu sắc",
                    values: [{ id: "val-red", value: "Đỏ nhung" }],
                  },
                ],
                variants: [
                  {
                    id: "var-1",
                    title: "Đỏ nhung",
                  },
                  {
                    id: "var-unmatched",
                    title: "Màu Không Tồn Tại",
                  },
                ],
              },
            ]),
          },
        },
        insert: vi.fn().mockReturnValue({
          values: vi.fn().mockReturnValue({
            onConflictDoNothing: vi.fn().mockReturnValue({
              returning: vi
                .fn()
                .mockResolvedValue([
                  { variantId: "var-1", optionValueId: "val-red" },
                ]),
            }),
          }),
        }),
      } as any;

      const summary = await backfillVariantOptionValues(mockDb);

      expect(summary.productsProcessed).toBe(1);
      expect(summary.variantsProcessed).toBe(2);
      expect(summary.linksCreated).toBe(1);
      expect(summary.unmatchedVariants).toBe(1);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining(
          'Variant "Màu Không Tồn Tại" (id: var-unmatched) on product "Áo Dài Gấm" (id: prod-1) could not be matched',
        ),
      );

      warnSpy.mockRestore();
    });

    it("is idempotent: running a second time creates 0 duplicate links", async () => {
      const mockDb = {
        query: {
          products: {
            findMany: vi.fn().mockResolvedValue([
              {
                id: "prod-1",
                title: "Áo Dài",
                options: [
                  {
                    name: "Kích cỡ",
                    values: [{ id: "val-s", value: "S" }],
                  },
                ],
                variants: [
                  {
                    id: "var-1",
                    title: "S",
                  },
                ],
              },
            ]),
          },
        },
        insert: vi.fn().mockReturnValue({
          values: vi.fn().mockReturnValue({
            onConflictDoNothing: vi.fn().mockReturnValue({
              // Second run: onConflictDoNothing returns empty array
              returning: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
      } as any;

      const summary = await backfillVariantOptionValues(mockDb);
      expect(summary.linksCreated).toBe(0);
    });

    it("persists variant option values in createProduct transaction", async () => {
      const client = createProcedureClient(createProduct, {
        context: () => ({
          user: { id: "user-1", email: "test@example.com", name: "Tester" },
          staff: {
            id: "staff-1",
            userId: "user-1",
            storeId: "store-1",
            role: "owner" as const,
            status: "active" as const,
          },
          store: { id: "store-1" },
        }),
      });

      const insertedLinks: any[] = [];
      const mockTx = {
        insert: vi.fn((table: any) => ({
          values: vi.fn((vals: any) => {
            if (table === productVariantOptionValues) {
              insertedLinks.push(...vals);
            }
            return {
              returning: vi.fn().mockResolvedValue(
                Array.isArray(vals)
                  ? vals.map((v: any) => ({
                      id: crypto.randomUUID(),
                      createdAt: new Date(),
                      updatedAt: new Date(),
                      ...v,
                    }))
                  : [
                      {
                        id: crypto.randomUUID(),
                        createdAt: new Date(),
                        updatedAt: new Date(),
                        ...vals,
                      },
                    ],
              ),
              onConflictDoNothing: vi.fn().mockResolvedValue(vals),
            };
          }),
        })),
      };

      vi.spyOn(db, "transaction").mockImplementationOnce(async (cb: any) =>
        cb(mockTx),
      );

      await client({
        title: "Áo Dài Lụa",
        options: [
          {
            name: "Màu sắc",
            position: 0,
            values: ["Đỏ", "Xanh"],
          },
        ],
        variants: [
          {
            title: "Đỏ",
            sku: "AD-RED",
            price: 500000,
            optionValues: { "Màu sắc": "Đỏ" },
          },
        ],
      });

      expect(insertedLinks).toHaveLength(1);
      expect(insertedLinks[0]).toHaveProperty("variantId");
      expect(insertedLinks[0]).toHaveProperty("optionValueId");
    });
  });
});
