import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import { createOrder } from "@/orpc/router/orders.ts";

const mockUser = {
  id: "u0000000-0000-4000-a000-000000000001",
  email: "owner@filixer.test",
  name: "Store Owner",
};

const createMockStaff = (role: "owner" | "manager" = "owner") =>
  ({
    id: "s0000000-0000-4000-a000-000000000001",
    role,
    status: "active" as const,
    storeId: "st000000-0000-4000-a000-000000000001",
    userId: "u0000000-0000-4000-a000-000000000001",
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

const mockStore = {
  id: "st000000-0000-4000-a000-000000000001",
  name: "Filixer Shop",
  locale: "vi-VN",
  currency: "VND",
  timezone: "Asia/Ho_Chi_Minh",
  weightUnit: "kg",
  dimensionUnit: "cm",
  contactEmail: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as any;

describe("Orders Automatic Shipping & Tax Engine (QC 11 Acceptance Tests)", () => {
  const customerId = "c0000000-0000-4000-a000-000000000001";
  const variantId1 = "b0000000-0000-4000-a000-000000000001";
  const variantId2 = "b0000000-0000-4000-a000-000000000002";

  const setupMockTx = (options: {
    variants: Array<{
      id: string;
      sku: string;
      price: string;
      weight: string | null;
      title?: string;
      productTitle?: string;
    }>;
    zones: Array<{
      id: string;
      name: string;
      countries: string[];
      rates: Array<{
        id: string;
        name: string;
        type: "flat" | "price_based" | "weight_based";
        price: string;
        minValue: string | null;
        maxValue: string | null;
        createdAt: Date;
      }>;
    }>;
    taxRates?: Array<{
      id: string;
      name: string;
      rate: string;
      country: string;
      province: string | null;
      isCompound: boolean;
      isInclusive: boolean;
      isActive: boolean;
    }>;
    customerAddress?: {
      addressLine1: string;
      city: string;
      country: string;
      province: string | null;
    } | null;
  }) => {
    let insertedOrderValues: any = null;

    const mockTx = {
      select: vi.fn().mockImplementation(() => {
        return {
          from: vi.fn().mockImplementation(() => {
            return {
              where: vi.fn().mockImplementation(() => {
                return {
                  limit: vi.fn().mockImplementation(() => {
                    // Check if query is for customer
                    return Promise.resolve([
                      {
                        id: customerId,
                        firstName: "An",
                        lastName: "Nguyen",
                        email: "an@example.com",
                        phone: "0901234567",
                      },
                    ]);
                  }),
                  orderBy: vi.fn().mockImplementation(() => {
                    return {
                      limit: vi.fn().mockImplementation(() => {
                        if (options.customerAddress) {
                          return Promise.resolve([
                            {
                              id: "addr-1",
                              customerId,
                              addressLine1:
                                options.customerAddress.addressLine1,
                              addressLine2: null,
                              city: options.customerAddress.city,
                              province: options.customerAddress.province,
                              country: options.customerAddress.country,
                              isDefault: true,
                            },
                          ]);
                        }
                        return Promise.resolve([]);
                      }),
                    };
                  }),
                };
              }),
              innerJoin: vi.fn().mockReturnValue({
                where: vi.fn().mockImplementation(() => {
                  return Promise.resolve(
                    options.variants.map((v) => ({
                      id: v.id,
                      sku: v.sku,
                      price: v.price,
                      weight: v.weight,
                      variantTitle: v.title ?? "Standard",
                      productTitle: v.productTitle ?? "Test Product",
                      productStatus: "active",
                    })),
                  );
                }),
              }),
            };
          }),
        };
      }),
      query: {
        shippingZones: {
          findMany: vi.fn().mockImplementation(() => {
            return Promise.resolve(options.zones);
          }),
        },
        taxRates: {
          findMany: vi.fn().mockImplementation(() => {
            return Promise.resolve(options.taxRates ?? []);
          }),
        },
      },
      insert: vi.fn().mockImplementation(() => {
        return {
          values: vi.fn().mockImplementation((val: any) => {
            return {
              returning: vi.fn().mockImplementation(() => {
                if (Array.isArray(val)) {
                  // inserting orderItems
                  return Promise.resolve(
                    val.map((row, idx) => ({
                      id: `d0000000-0000-4000-a000-00000000000${idx + 2}`,
                      createdAt: new Date(),
                      ...row,
                    })),
                  );
                }
                // inserting orders
                insertedOrderValues = val;
                return Promise.resolve([
                  {
                    id: "d0000000-0000-4000-a000-000000000001",
                    orderNumber: "#1001",
                    cancelReason: null,
                    cancelledAt: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                    ...val,
                  },
                ]);
              }),
            };
          }),
        };
      }),
    };

    vi.spyOn(db, "transaction").mockImplementationOnce(
      async (cb: any) => await cb(mockTx),
    );

    return {
      getInsertedOrder: () => insertedOrderValues,
    };
  };

  it("1. zone VN + rate price_based 500k–1tr (30k), variant pinned 800k -> subtotal 800k, totalShipping = 30000", async () => {
    const { getInsertedOrder } = setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-800",
          price: "800000.00",
          weight: "1.00",
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-mid",
              name: "Tier 500k-1M",
              type: "price_based",
              price: "30000.00",
              minValue: "500000.00",
              maxValue: "1000000.00",
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    const res = await client({
      customerId,
      paymentMethod: "cod",
      items: [{ variantId: variantId1, quantity: 1 }],
    });

    expect(parseFloat(res.subtotalPrice)).toBe(800000);
    expect(parseFloat(res.totalShipping)).toBe(30000);
    expect(parseFloat(res.totalPrice)).toBe(830000);
    expect(getInsertedOrder().totalShipping).toBe("30000.00");
  });

  it("2. order matches no shipping rates -> throws 422 { field: 'shipping', reason: 'no_rate' }", async () => {
    setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-800",
          price: "800000.00",
          weight: "1.00",
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-high",
              name: "Tier 2M-3M",
              type: "price_based",
              price: "10000.00",
              minValue: "2000000.00",
              maxValue: "3000000.00",
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId,
        paymentMethod: "cod",
        items: [{ variantId: variantId1, quantity: 1 }],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "shipping", reason: "no_rate" },
    });
  });

  it("3. weight_based rate and product_variants.weight = NULL -> throws 422 { field: 'shipping', reason: 'missing_weight' }", async () => {
    setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-NO-WEIGHT",
          price: "800000.00",
          weight: null, // Null weight
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-wt",
              name: "Weight 0-5kg",
              type: "weight_based",
              price: "35000.00",
              minValue: "0.00",
              maxValue: "5.00",
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId,
        paymentMethod: "cod",
        items: [{ variantId: variantId1, quantity: 1 }],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "shipping", reason: "missing_weight" },
    });
  });

  it("4. tax inclusive rate 0.1000 -> totalTax = subtotal − subtotal/1.1 (rounded 2 decimals), totalPrice = subtotal + shipping", async () => {
    const { getInsertedOrder } = setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-TAX",
          price: "110000.00",
          weight: "1.00",
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-flat",
              name: "Standard Flat",
              type: "flat",
              price: "30000.00",
              minValue: null,
              maxValue: null,
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      taxRates: [
        {
          id: "vat-10",
          name: "VAT 10%",
          rate: "0.1000",
          country: "VN",
          province: null,
          isCompound: false,
          isInclusive: true,
          isActive: true,
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    const res = await client({
      customerId,
      paymentMethod: "cod",
      items: [{ variantId: variantId1, quantity: 1 }],
    });

    // Subtotal: 110,000 VND
    // Inclusive Tax: 110000 - 110000 / 1.1 = 10000.00 VND
    // Shipping: 30,000 VND
    // Total Price: 110,000 + 30,000 = 140,000 VND (tax already inside subtotal)
    expect(parseFloat(res.subtotalPrice)).toBe(110000);
    expect(parseFloat(res.totalTax)).toBe(10000);
    expect(parseFloat(res.totalShipping)).toBe(30000);
    expect(parseFloat(res.totalPrice)).toBe(140000);
    expect(getInsertedOrder().totalTax).toBe("10000.00");
    expect(getInsertedOrder().totalPrice).toBe("140000.00");
  });

  it("5. client sends shippingFee: 1, taxFee: 999999 -> stripped from persistence, invoice uses server rates", async () => {
    const { getInsertedOrder } = setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-SPOOF",
          price: "500000.00",
          weight: "1.00",
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-flat",
              name: "Standard Flat",
              type: "flat",
              price: "45000.00",
              minValue: null,
              maxValue: null,
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    const res = await client({
      customerId,
      paymentMethod: "cod",
      items: [{ variantId: variantId1, quantity: 1 }],
      shippingFee: 1,
      taxFee: 999999,
    } as any);

    expect(parseFloat(res.totalShipping)).toBe(45000);
    expect(parseFloat(res.totalTax)).toBe(0);
    expect(parseFloat(res.totalPrice)).toBe(545000);
    expect(getInsertedOrder().totalShipping).toBe("45000.00");
    expect(getInsertedOrder().totalTax).toBe("0.00");
  });

  it("6. zone weight_based 0–5kg; order with variant A (weight=1kg) and variant B (weight=NULL) -> throws 422 { field: 'shipping', reason: 'missing_weight' }", async () => {
    setupMockTx({
      variants: [
        {
          id: variantId1,
          sku: "SKU-A",
          price: "200000.00",
          weight: "1.00",
        },
        {
          id: variantId2,
          sku: "SKU-B",
          price: "200000.00",
          weight: null, // Null weight
        },
      ],
      zones: [
        {
          id: "z-vn",
          name: "Vietnam Zone",
          countries: ["VN"],
          rates: [
            {
              id: "rate-wt-0-5",
              name: "Weight 0-5kg",
              type: "weight_based",
              price: "25000.00",
              minValue: "0.00",
              maxValue: "5.00",
              createdAt: new Date("2026-01-01"),
            },
          ],
        },
      ],
      customerAddress: {
        addressLine1: "123 Le Loi",
        city: "Ho Chi Minh",
        country: "VN",
        province: null,
      },
    });

    const client = createProcedureClient(createOrder, {
      context: {
        user: mockUser,
        staff: createMockStaff("owner"),
        store: mockStore,
      },
    });

    await expect(
      client({
        customerId,
        paymentMethod: "cod",
        items: [
          { variantId: variantId1, quantity: 1 },
          { variantId: variantId2, quantity: 1 },
        ],
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: { field: "shipping", reason: "missing_weight" },
    });
  });
});
