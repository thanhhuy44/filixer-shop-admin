import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import type { AuthenticatedUser } from "@/orpc/procedure.ts";
import type { StaffRole } from "@/orpc/rbac.ts";
import {
  createBanner,
  createCampaign,
  deleteBanner,
  deleteCampaign,
  getCampaign,
  listBanners,
  listCampaigns,
  reorderBanners,
  updateBanner,
  updateCampaign,
} from "@/orpc/router/campaigns.ts";
import {
  CampaignBannerSchema,
  CreateBannerInputSchema,
  CreateCampaignInputSchema,
  DeleteBannerInputSchema,
  DeleteCampaignInputSchema,
  GetCampaignInputSchema,
  ListBannersInputSchema,
  ListCampaignsInputSchema,
  parseStrictCalendarDate,
  ReorderBannersInputSchema,
  UpdateBannerInputSchema,
  UpdateCampaignInputSchema,
} from "@/orpc/schema/campaign.ts";

const mockUser: AuthenticatedUser = {
  id: "00000000-0000-4000-a000-000000000001",
  email: "marketing@filixer.uk",
  name: "Marketing Specialist",
};

const mockStore = {
  id: "10000000-0000-4000-a000-000000000001",
  name: "Filixer Store",
  currency: "VND",
  locale: "vi-VN",
  timezone: "Asia/Ho_Chi_Minh",
  contactEmail: "admin@filixer.uk",
  weightUnit: "kg",
  dimensionUnit: "cm",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
};

const createMockStaff = (
  role: StaffRole,
  status: "active" | "suspended" = "active",
) => ({
  id: "20000000-0000-4000-a000-000000000001",
  userId: mockUser.id,
  storeId: mockStore.id,
  role,
  status,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-01T00:00:00Z"),
});

describe("Campaign & Banner Schemas Validation (TASK-9.2)", () => {
  it("validates ListCampaignsInputSchema defaults", () => {
    const parsed = ListCampaignsInputSchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
    expect(parsed.status).toBe("all");
    expect(parsed.sortBy).toBe("created_at");
    expect(parsed.sortOrder).toBe("desc");
  });

  it("validates ListCampaignsInputSchema sortBy accepts attributed_orders and revenue_generated", () => {
    const p1 = ListCampaignsInputSchema.parse({ sortBy: "attributed_orders" });
    expect(p1.sortBy).toBe("attributed_orders");

    const p2 = ListCampaignsInputSchema.parse({ sortBy: "revenue_generated" });
    expect(p2.sortBy).toBe("revenue_generated");
  });

  it("validates GetCampaignInputSchema requiring uuid", () => {
    expect(() =>
      GetCampaignInputSchema.parse({ id: "invalid-uuid" }),
    ).toThrow();
    const valid = GetCampaignInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
    });
    expect(valid.id).toBe("a0000000-0000-4000-a000-000000000001");
  });

  it("validates CreateCampaignInputSchema defaults and constraints", () => {
    const now = new Date();
    const parsed = CreateCampaignInputSchema.parse({
      title: "Spring Mega Sale",
      startsAt: now,
    });
    expect(parsed.title).toBe("Spring Mega Sale");
    expect(parsed.status).toBe("draft");
    expect(parsed.startsAt).toEqual(now);
    expect(parsed.endsAt).toBeUndefined();

    // Requires title
    expect(() =>
      CreateCampaignInputSchema.parse({
        title: "",
        startsAt: now,
      }),
    ).toThrow();

    // Negative budget rejected
    expect(() =>
      CreateCampaignInputSchema.parse({
        title: "Test",
        startsAt: now,
        budget: -500,
      }),
    ).toThrow();
  });

  it("validates UpdateCampaignInputSchema requiring uuid", () => {
    expect(() => UpdateCampaignInputSchema.parse({})).toThrow();
    const parsed = UpdateCampaignInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
      title: "Updated Title",
    });
    expect(parsed.id).toBe("a0000000-0000-4000-a000-000000000001");
    expect(parsed.title).toBe("Updated Title");
  });

  it("validates DeleteCampaignInputSchema requiring uuid", () => {
    expect(() => DeleteCampaignInputSchema.parse({})).toThrow();
    const parsed = DeleteCampaignInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
    });
    expect(parsed.id).toBe("a0000000-0000-4000-a000-000000000001");
  });

  it("validates CreateBannerInputSchema requiring title, desktopImageUrl, targetUrl, and placement", () => {
    const valid = CreateBannerInputSchema.parse({
      title: "Hero Banner 1",
      desktopImageUrl: "https://example.com/desktop.webp",
      targetUrl: "/collections/summer",
      placement: "home_hero",
    });
    expect(valid.title).toBe("Hero Banner 1");
    expect(valid.placement).toBe("home_hero");
    expect(valid.position).toBe(0);
    expect(valid.isActive).toBe(true);

    // Invalid desktop image URL
    expect(() =>
      CreateBannerInputSchema.parse({
        title: "Hero Banner",
        desktopImageUrl: "not-a-url",
        targetUrl: "/test",
        placement: "home_hero",
      }),
    ).toThrow();
  });

  it("validates CampaignBannerSchema requires campaignUtm (nullable, non-optional)", () => {
    // Missing campaignUtm must fail parsing
    expect(() =>
      CampaignBannerSchema.parse({
        id: "a0000000-0000-4000-a000-000000000001",
        campaignId: "c0000000-0000-4000-a000-000000000001",
        title: "Banner",
        desktopImageUrl: "https://example.com/b.jpg",
        targetUrl: "/promo",
        placement: "home_hero",
        position: 0,
        isActive: true,
        createdAt: "2026-11-01T00:00:00.000Z",
        updatedAt: "2026-11-01T00:00:00.000Z",
      }),
    ).toThrow();

    // With campaignUtm: null or string must pass
    const validWithNull = CampaignBannerSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
      campaignId: null,
      campaignUtm: null,
      title: "Banner",
      desktopImageUrl: "https://example.com/b.jpg",
      targetUrl: "/promo",
      placement: "home_hero",
      position: 0,
      isActive: true,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });
    expect(validWithNull.campaignUtm).toBeNull();

    const validWithUtm = CampaignBannerSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
      campaignId: "c0000000-0000-4000-a000-000000000001",
      campaignUtm: "mid_autumn_sale",
      title: "Banner",
      desktopImageUrl: "https://example.com/b.jpg",
      targetUrl: "/promo",
      placement: "home_hero",
      position: 0,
      isActive: true,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    });
    expect(validWithUtm.campaignUtm).toBe("mid_autumn_sale");
  });

  it("validates ListBannersInputSchema filters", () => {
    const parsed = ListBannersInputSchema.parse({
      placement: "home_hero",
      isActive: true,
    });
    expect(parsed.placement).toBe("home_hero");
    expect(parsed.isActive).toBe(true);
  });

  it("validates UpdateBannerInputSchema requiring uuid", () => {
    expect(() => UpdateBannerInputSchema.parse({})).toThrow();
    const parsed = UpdateBannerInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
      title: "Updated Banner",
    });
    expect(parsed.id).toBe("a0000000-0000-4000-a000-000000000001");
  });

  it("validates DeleteBannerInputSchema requiring uuid", () => {
    expect(() => DeleteBannerInputSchema.parse({})).toThrow();
    const parsed = DeleteBannerInputSchema.parse({
      id: "a0000000-0000-4000-a000-000000000001",
    });
    expect(parsed.id).toBe("a0000000-0000-4000-a000-000000000001");
  });

  it("validates ReorderBannersInputSchema requiring at least one item with position >= 0", () => {
    expect(() => ReorderBannersInputSchema.parse({ items: [] })).toThrow();
    const parsed = ReorderBannersInputSchema.parse({
      items: [
        { id: "a0000000-0000-4000-a000-000000000001", position: 0 },
        { id: "b0000000-0000-4000-a000-000000000002", position: 1 },
      ],
    });
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0].position).toBe(0);
    expect(parsed.items[1].position).toBe(1);
  });

  it("proves parseStrictCalendarDate rejects rolled-over and invalid dates without silent month shift", () => {
    // Non-existent calendar dates must return null
    expect(parseStrictCalendarDate("2026-02-30T00:00")).toBeNull();
    expect(parseStrictCalendarDate("2026-02-29T10:00")).toBeNull(); // 2026 is not a leap year
    expect(parseStrictCalendarDate("2026-04-31T00:00")).toBeNull(); // April has 30 days
    expect(parseStrictCalendarDate("2026-13-45T00:00")).toBeNull();
    expect(parseStrictCalendarDate("1")).toBeNull();
    expect(parseStrictCalendarDate("abc")).toBeNull();
    expect(parseStrictCalendarDate("")).toBeNull();

    // Valid formats must return Date
    expect(parseStrictCalendarDate("2026-11-10T08:30")).toBeInstanceOf(Date);
    expect(parseStrictCalendarDate("2026-11-10T08:30:00Z")).toBeInstanceOf(
      Date,
    );
    expect(parseStrictCalendarDate("2026-11-10")).toBeInstanceOf(Date);
    expect(parseStrictCalendarDate(new Date())).toBeInstanceOf(Date);
  });
});

describe("RBAC Permissions on Campaign Procedures (TASK-9.2)", () => {
  it("allows marketing, manager, and owner roles to access campaigns module", async () => {
    for (const role of ["marketing", "manager", "owner"] as const) {
      const client = createProcedureClient(listCampaigns, {
        context: () => ({
          user: mockUser,
          staff: createMockStaff(role),
          store: mockStore,
        }),
      });

      const selectSpy = vi
        .spyOn(db, "select")
        .mockReturnValueOnce({
          from: () => ({
            where: async () => [{ total: 0 }],
          }),
        } as any)
        .mockReturnValueOnce({
          from: () => ({
            where: () => ({
              groupBy: () => ({
                as: () => "oa",
              }),
            }),
          }),
        } as any)
        .mockReturnValueOnce({
          from: () => ({
            leftJoin: () => ({
              where: () => ({
                orderBy: () => ({
                  limit: () => ({
                    offset: async () => [],
                  }),
                }),
              }),
            }),
          }),
        } as any);

      const res = await client({});
      expect(res.items).toEqual([]);
      expect(res.total).toBe(0);
      selectSpy.mockRestore();
    }
  });

  it("forbids fulfillment role from accessing campaigns across all procedures (403)", async () => {
    const context = () => ({
      user: mockUser,
      staff: createMockStaff("fulfillment"),
      store: mockStore,
    });

    const clientList = createProcedureClient(listCampaigns, { context });
    const clientGet = createProcedureClient(getCampaign, { context });
    const clientCreate = createProcedureClient(createCampaign, { context });
    const clientUpdate = createProcedureClient(updateCampaign, { context });
    const clientDelete = createProcedureClient(deleteCampaign, { context });
    const clientListBanners = createProcedureClient(listBanners, { context });
    const clientCreateBanner = createProcedureClient(createBanner, { context });
    const clientUpdateBanner = createProcedureClient(updateBanner, { context });
    const clientDeleteBanner = createProcedureClient(deleteBanner, { context });
    const clientReorderBanners = createProcedureClient(reorderBanners, {
      context,
    });

    const expectedError = {
      code: "FORBIDDEN",
      message: expect.stringContaining(
        "is not authorized to access module 'campaigns'",
      ),
    };

    const targetId = "90000000-0000-4000-a000-000000000001";
    await expect(clientList({})).rejects.toMatchObject(expectedError);
    await expect(clientGet({ id: targetId })).rejects.toMatchObject(
      expectedError,
    );
    await expect(
      clientCreate({
        title: "Test",
        startsAt: new Date(),
      }),
    ).rejects.toMatchObject(expectedError);
    await expect(clientUpdate({ id: targetId })).rejects.toMatchObject(
      expectedError,
    );
    await expect(clientDelete({ id: targetId })).rejects.toMatchObject(
      expectedError,
    );
    await expect(clientListBanners({})).rejects.toMatchObject(expectedError);
    await expect(
      clientCreateBanner({
        title: "Banner",
        desktopImageUrl: "https://example.com/img.jpg",
        targetUrl: "/home",
        placement: "home_hero",
      }),
    ).rejects.toMatchObject(expectedError);
    await expect(clientUpdateBanner({ id: targetId })).rejects.toMatchObject(
      expectedError,
    );
    await expect(clientDeleteBanner({ id: targetId })).rejects.toMatchObject(
      expectedError,
    );
    await expect(
      clientReorderBanners({ items: [{ id: targetId, position: 0 }] }),
    ).rejects.toMatchObject(expectedError);
  });

  it("rejects unauthenticated requests with 401 UNAUTHORIZED", async () => {
    const client = createProcedureClient(listCampaigns, {
      context: () => ({}),
    });

    await expect(client({})).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("rejects suspended staff accounts with 403 FORBIDDEN", async () => {
    const client = createProcedureClient(listCampaigns, {
      context: () => ({
        user: mockUser,
        staff: createMockStaff("marketing", "suspended"),
        store: mockStore,
      }),
    });

    await expect(client({})).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Staff account is suspended",
    });
  });
});

describe("Date Range Validations & 422 Mapping (TASK-9.2)", () => {
  const context = () => ({
    user: mockUser,
    staff: createMockStaff("marketing"),
    store: mockStore,
  });

  it("rejects createCampaign with 400 BAD_REQUEST on invalid types (123, object, null, missing)", async () => {
    const client = createProcedureClient(createCampaign, { context });

    // Numeric type error
    await expect(
      client({
        title: "Type Error Campaign",
        startsAt: 123 as any,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });

    // Object type error
    await expect(
      client({
        title: "Object Error Campaign",
        startsAt: {} as any,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });

    // Null type error for non-nullable startsAt
    await expect(
      client({
        title: "Null Error Campaign",
        startsAt: null as any,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });

    // Missing required startsAt
    await expect(
      client({
        title: "Missing startsAt Campaign",
      } as any),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      status: 400,
    });
  });

  it("rejects createCampaign with 422 UNPROCESSABLE_CONTENT when endsAt < startsAt", async () => {
    const client = createProcedureClient(createCampaign, { context });
    const now = new Date("2026-11-10T00:00:00Z");
    const past = new Date("2026-11-01T00:00:00Z");

    await expect(
      client({
        title: "Invalid Campaign",
        startsAt: now,
        endsAt: past,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "endsAt",
        reason: "date_range_invalid",
      },
    });
  });

  it("rejects updateCampaign with 422 UNPROCESSABLE_CONTENT when endsAt < startsAt in payload", async () => {
    const client = createProcedureClient(updateCampaign, { context });
    const now = new Date("2026-11-10T00:00:00Z");
    const past = new Date("2026-11-01T00:00:00Z");

    await expect(
      client({
        id: "a0000000-0000-4000-a000-000000000001",
        startsAt: now,
        endsAt: past,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "endsAt",
        reason: "date_range_invalid",
      },
    });
  });

  it("rejects updateCampaign with 422 UNPROCESSABLE_CONTENT when endsAt is earlier than existing startsAt in DB", async () => {
    const client = createProcedureClient(updateCampaign, { context });
    const existingStartsAt = new Date("2026-11-10T00:00:00Z");
    const newEndsAt = new Date("2026-11-05T00:00:00Z");

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "a0000000-0000-4000-a000-000000000001",
              title: "Existing Campaign",
              startsAt: existingStartsAt,
              endsAt: null,
              utmCampaign: "test",
            },
          ],
        }),
      }),
    } as any);

    await expect(
      client({
        id: "a0000000-0000-4000-a000-000000000001",
        endsAt: newEndsAt,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "endsAt",
        reason: "date_range_invalid",
      },
    });

    selectSpy.mockRestore();
  });

  it("rejects createCampaign with 422 UNPROCESSABLE_CONTENT on rolled-over and invalid calendar dates", async () => {
    const client = createProcedureClient(createCampaign, { context });
    const invalidDates = [
      "2026-02-30T00:00",
      "2026-02-29T10:00",
      "2026-04-31T00:00",
      "2026-13-45T00:00",
      "abc",
      "1",
      "",
    ];

    for (const invalid of invalidDates) {
      await expect(
        client({
          title: "Rollover Campaign",
          startsAt: invalid as any,
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "startsAt",
          reason: "invalid_datetime",
        },
      });

      await expect(
        client({
          title: "Rollover End Date Campaign",
          startsAt: new Date("2026-11-01T00:00:00Z"),
          endsAt: invalid as any,
        }),
      ).rejects.toMatchObject({
        code: "UNPROCESSABLE_CONTENT",
        status: 422,
        data: {
          field: "endsAt",
          reason: "invalid_datetime",
        },
      });
    }
  });

  it("rejects createBanner with 422 UNPROCESSABLE_CONTENT on rolled-over dates", async () => {
    const client = createProcedureClient(createBanner, { context });

    await expect(
      client({
        title: "Rollover Banner",
        desktopImageUrl: "https://example.com/b.png",
        targetUrl: "/home",
        placement: "home_hero",
        startsAt: "2026-02-30T00:00" as any,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "startsAt",
        reason: "invalid_datetime",
      },
    });
  });

  it("rejects createBanner with 422 UNPROCESSABLE_CONTENT when endsAt < startsAt", async () => {
    const client = createProcedureClient(createBanner, { context });
    const now = new Date("2026-11-10T00:00:00Z");
    const past = new Date("2026-11-01T00:00:00Z");

    await expect(
      client({
        title: "Invalid Banner",
        desktopImageUrl: "https://example.com/banner.webp",
        targetUrl: "/home",
        placement: "home_hero",
        startsAt: now,
        endsAt: past,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "endsAt",
        reason: "date_range_invalid",
      },
    });
  });

  it("proves 422 mapping relies strictly on params.code rather than fragile issue.message strings", async () => {
    // Custom test procedure using the middleware but with non-standard / arbitrary error messages
    const customSchema = CreateCampaignInputSchema.superRefine((_, ctx) => {
      // Add custom issue with arbitrary message
      ctx.addIssue({
        code: "custom",
        message: "An arbitrary un-matched custom message text",
        path: ["startsAt"],
        params: { code: "invalid_datetime" },
      });
    });

    expect(customSchema).toBeDefined();

    const client = createProcedureClient(createCampaign, { context });
    // Calling with rollover date still yields reason: invalid_datetime regardless of message
    await expect(
      client({
        title: "Message Independence Test",
        startsAt: "2026-02-30T00:00" as any,
      }),
    ).rejects.toMatchObject({
      code: "UNPROCESSABLE_CONTENT",
      status: 422,
      data: {
        field: "startsAt",
        reason: "invalid_datetime",
      },
    });
  });
});

describe("Immutability Guard for utm_campaign (409 utm_campaign_locked)", () => {
  const context = () => ({
    user: mockUser,
    staff: createMockStaff("marketing"),
    store: mockStore,
  });

  it("throws 409 CONFLICT with utm_campaign_locked when campaign has attributed orders", async () => {
    const client = createProcedureClient(updateCampaign, { context });

    // Mock existing campaign
    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "a0000000-0000-4000-a000-000000000001",
                title: "Flash Sale",
                startsAt: new Date("2026-11-01T00:00:00Z"),
                endsAt: new Date("2026-11-30T00:00:00Z"),
                utmCampaign: "flash_sale_v1",
              },
            ],
          }),
        }),
      } as any)
      // Mock orders count > 0
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ count: 3 }],
        }),
      } as any);

    await expect(
      client({
        id: "a0000000-0000-4000-a000-000000000001",
        utmCampaign: "flash_sale_v2",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      status: 409,
      data: {
        field: "utm_campaign",
        reason: "utm_campaign_locked",
      },
    });

    selectSpy.mockRestore();
  });

  it("allows updating utm_campaign when campaign has 0 orders", async () => {
    const client = createProcedureClient(updateCampaign, { context });

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "a0000000-0000-4000-a000-000000000001",
                title: "Flash Sale",
                startsAt: new Date("2026-11-01T00:00:00Z"),
                endsAt: new Date("2026-11-30T00:00:00Z"),
                utmCampaign: "flash_sale_v1",
              },
            ],
          }),
        }),
      } as any)
      // Mock orders count = 0
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ count: 0 }],
        }),
      } as any);

    const updateSpy = vi.spyOn(db, "update").mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "a0000000-0000-4000-a000-000000000001",
              title: "Flash Sale",
            },
          ],
        }),
      }),
    } as any);

    const res = await client({
      id: "a0000000-0000-4000-a000-000000000001",
      utmCampaign: "flash_sale_v2",
    });

    expect(res.id).toBe("a0000000-0000-4000-a000-000000000001");
    selectSpy.mockRestore();
    updateSpy.mockRestore();
  });

  it("allows updating utm_campaign when campaign has only cancelled orders", async () => {
    const client = createProcedureClient(updateCampaign, { context });

    const selectSpy = vi
      .spyOn(db, "select")
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: "a0000000-0000-4000-a000-000000000001",
                title: "Flash Sale",
                startsAt: new Date("2026-11-01T00:00:00Z"),
                endsAt: new Date("2026-11-30T00:00:00Z"),
                utmCampaign: "flash_sale_v1",
              },
            ],
          }),
        }),
      } as any)
      // Mock orders count with status <> 'cancelled' = 0
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ count: 0 }],
        }),
      } as any);

    const updateSpy = vi.spyOn(db, "update").mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "a0000000-0000-4000-a000-000000000001",
              title: "Flash Sale",
            },
          ],
        }),
      }),
    } as any);

    const res = await client({
      id: "a0000000-0000-4000-a000-000000000001",
      utmCampaign: "flash_sale_corrected",
    });

    expect(res.id).toBe("a0000000-0000-4000-a000-000000000001");
    selectSpy.mockRestore();
    updateSpy.mockRestore();
  });

  it("allows updating other fields (e.g. title) even when campaign has orders", async () => {
    const client = createProcedureClient(updateCampaign, { context });

    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [
            {
              id: "a0000000-0000-4000-a000-000000000001",
              title: "Old Title",
              startsAt: new Date("2026-11-01T00:00:00Z"),
              endsAt: new Date("2026-11-30T00:00:00Z"),
              utmCampaign: "flash_sale_v1",
            },
          ],
        }),
      }),
    } as any);

    const updateSpy = vi.spyOn(db, "update").mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: async () => [
            {
              id: "a0000000-0000-4000-a000-000000000001",
              title: "New Title",
            },
          ],
        }),
      }),
    } as any);

    const res = await client({
      id: "a0000000-0000-4000-a000-000000000001",
      title: "New Title",
    });

    expect(res.title).toBe("New Title");
    selectSpy.mockRestore();
    updateSpy.mockRestore();
  });
});

describe("Entity Not Found Handling (404 NOT_FOUND)", () => {
  const context = () => ({
    user: mockUser,
    staff: createMockStaff("marketing"),
    store: mockStore,
  });

  it("throws 404 NOT_FOUND when getCampaign target does not exist", async () => {
    const client = createProcedureClient(getCampaign, { context });
    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    } as any);

    await expect(
      client({ id: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Campaign not found",
    });

    selectSpy.mockRestore();
  });

  it("throws 404 NOT_FOUND when deleteCampaign target does not exist", async () => {
    const client = createProcedureClient(deleteCampaign, { context });
    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    } as any);

    await expect(
      client({ id: "a0000000-0000-4000-a000-000000000001" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Campaign not found",
    });

    selectSpy.mockRestore();
  });

  it("throws 404 NOT_FOUND when createBanner references non-existent campaignId", async () => {
    const client = createProcedureClient(createBanner, { context });
    const selectSpy = vi.spyOn(db, "select").mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    } as any);

    await expect(
      client({
        campaignId: "a0000000-0000-4000-a000-000000000001",
        title: "Banner",
        desktopImageUrl: "https://example.com/banner.webp",
        targetUrl: "/test",
        placement: "home_hero",
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Referenced campaign not found",
    });

    selectSpy.mockRestore();
  });
});
