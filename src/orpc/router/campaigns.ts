import { ORPCError, os } from "@orpc/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { db } from "@/db/index.ts";
import { campaignBanners, campaigns, orders } from "@/db/schema.ts";
import { handleCampaignDbError } from "@/orpc/db-error.ts";
import { requireModule } from "@/orpc/procedure.ts";
import {
  BannerMutationOutputSchema,
  CampaignMutationOutputSchema,
  CreateBannerInputSchema,
  CreateCampaignInputSchema,
  DeleteBannerInputSchema,
  DeleteBannerOutputSchema,
  DeleteCampaignInputSchema,
  DeleteCampaignOutputSchema,
  GetCampaignInputSchema,
  GetCampaignOutputSchema,
  ListBannersInputSchema,
  ListBannersOutputSchema,
  ListCampaignsInputSchema,
  ListCampaignsOutputSchema,
  ReorderBannersInputSchema,
  ReorderBannersOutputSchema,
  UpdateBannerInputSchema,
  UpdateCampaignInputSchema,
} from "@/orpc/schema/campaign.ts";

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

/**
 * Translates Zod date validation errors on input to typed 422 UNPROCESSABLE_CONTENT
 * to align API contract and acceptance criteria.
 *
 * Matches by structure on field path (startsAt or endsAt) AND the presence of params.code,
 * strictly leaving type errors (e.g. startsAt: 123, null, object, missing field) as 400 BAD_REQUEST.
 *
 * Reliably maps:
 * - params.code === "date_range_invalid": endsAt < startsAt
 * - params.code === "invalid_datetime": non-existent calendar date (e.g. 2026-02-30) or malformed datetime string
 */
const campaignDateValidationMiddleware = os.middleware(async ({ next }) => {
  try {
    return await next();
  } catch (err) {
    if (err instanceof ORPCError && err.code === "BAD_REQUEST") {
      const data = err.data as
        | {
            issues?: Array<{
              path?: unknown[];
              message?: string;
              params?: { code?: string };
            }>;
          }
        | undefined;
      const dateIssue = data?.issues?.find((i) =>
        Boolean(
          i.path?.some((p) => p === "startsAt" || p === "endsAt") &&
          i.params?.code,
        ),
      );
      if (dateIssue && dateIssue.params?.code) {
        const field = dateIssue.path?.includes("startsAt")
          ? "startsAt"
          : "endsAt";
        const reason = dateIssue.params.code;
        const message =
          reason === "date_range_invalid"
            ? "End date must be greater than or equal to start date"
            : `Invalid ${field} datetime format or calendar date does not exist`;

        throw new ORPCError("UNPROCESSABLE_CONTENT", {
          status: 422,
          message,
          data: { field, reason },
        });
      }
    }
    throw err;
  }
});

const campaignProcedure = requireModule("campaigns").use(
  campaignDateValidationMiddleware,
);

/**
 * Lists campaigns with single-pass SQL attribution calculation (O(1) queries).
 * Attribution counts non-cancelled orders linked to campaign_id (`orders.status <> 'cancelled'`).
 * Pending and archived orders are counted; refunds are intentionally not deducted in MVP.
 */
export const listCampaigns = campaignProcedure
  .input(ListCampaignsInputSchema)
  .output(ListCampaignsOutputSchema)
  .handler(async ({ input }) => {
    const { page, limit, q, status, sortBy, sortOrder } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (q) {
      const trimmed = q.trim();
      if (trimmed.length > 0) {
        const pattern = `%${escapeLikePattern(trimmed)}%`;
        conditions.push(
          or(
            ilike(campaigns.title, pattern),
            ilike(campaigns.utmCampaign, pattern),
          )!,
        );
      }
    }

    if (status !== "all") {
      conditions.push(eq(campaigns.status, status));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    // 1. Standalone count on campaigns table only (no fan-out possible)
    const [totalRecord] = await db
      .select({ total: count() })
      .from(campaigns)
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    // 2. Pre-aggregated attribution subquery grouped by campaign_id
    // Filters: campaign_id IS NOT NULL AND status <> 'cancelled'
    const ordersAgg = db
      .select({
        campaignId: orders.campaignId,
        attributedOrders: sql<number>`COUNT(${orders.id})::int`.as(
          "attributed_orders",
        ),
        revenueGenerated:
          sql<string>`round(COALESCE(SUM(${orders.totalPrice}), 0.00), 2)::text`.as(
            "revenue_generated",
          ),
        revenueNumeric:
          sql<number>`round(COALESCE(SUM(${orders.totalPrice}), 0.00), 2)`.as(
            "revenue_numeric",
          ),
      })
      .from(orders)
      .where(
        sql`${orders.campaignId} IS NOT NULL AND ${orders.status} <> ${"cancelled"}`,
      )
      .groupBy(orders.campaignId)
      .as("oa");

    let orderClause;
    const dir = sortOrder === "asc" ? asc : desc;
    if (sortBy === "starts_at") {
      orderClause = dir(campaigns.startsAt);
    } else if (sortBy === "title") {
      orderClause = dir(campaigns.title);
    } else if (sortBy === "budget") {
      orderClause = dir(campaigns.budget);
    } else if (sortBy === "attributed_orders") {
      orderClause = dir(sql`COALESCE(${ordersAgg.attributedOrders}, 0)`);
    } else if (sortBy === "revenue_generated") {
      orderClause = dir(sql`COALESCE(${ordersAgg.revenueNumeric}, 0.00)`);
    } else {
      orderClause = dir(campaigns.createdAt);
    }

    const rows = await db
      .select({
        id: campaigns.id,
        title: campaigns.title,
        status: campaigns.status,
        startsAt: campaigns.startsAt,
        endsAt: campaigns.endsAt,
        budget: campaigns.budget,
        utmSource: campaigns.utmSource,
        utmCampaign: campaigns.utmCampaign,
        createdAt: campaigns.createdAt,
        updatedAt: campaigns.updatedAt,
        attributedOrders: sql<number>`COALESCE(${ordersAgg.attributedOrders}, 0)::int`,
        revenueGenerated: sql<string>`COALESCE(${ordersAgg.revenueGenerated}, ${"0.00"})::text`,
      })
      .from(campaigns)
      .leftJoin(ordersAgg, sql`${ordersAgg.campaignId} = ${campaigns.id}`)
      .where(whereClause)
      .orderBy(orderClause, asc(campaigns.id))
      .limit(limit)
      .offset(offset);

    return {
      items: rows.map((r) => ({
        id: r.id,
        title: r.title,
        status: r.status,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt ? r.endsAt.toISOString() : null,
        budget: r.budget,
        utmSource: r.utmSource,
        utmCampaign: r.utmCampaign,
        attributedOrders: Number(r.attributedOrders),
        revenueGenerated: r.revenueGenerated,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages,
    };
  });

/**
 * Gets campaign details along with its associated promotional banners.
 */
export const getCampaign = campaignProcedure
  .input(GetCampaignInputSchema)
  .output(GetCampaignOutputSchema)
  .handler(async ({ input }) => {
    const rows = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, input.id))
      .limit(1);

    const campaign = rows[0] as typeof campaigns.$inferSelect | undefined;
    if (!campaign) {
      throw new ORPCError("NOT_FOUND", {
        message: "Campaign not found",
      });
    }

    const banners = await db
      .select()
      .from(campaignBanners)
      .where(eq(campaignBanners.campaignId, input.id))
      .orderBy(asc(campaignBanners.position), asc(campaignBanners.createdAt));

    return {
      id: campaign.id,
      title: campaign.title,
      description: campaign.description,
      status: campaign.status,
      startsAt: campaign.startsAt.toISOString(),
      endsAt: campaign.endsAt ? campaign.endsAt.toISOString() : null,
      budget: campaign.budget,
      utmSource: campaign.utmSource,
      utmCampaign: campaign.utmCampaign,
      createdAt: campaign.createdAt.toISOString(),
      updatedAt: campaign.updatedAt.toISOString(),
      banners: banners.map((b) => ({
        id: b.id,
        campaignId: b.campaignId,
        campaignUtm: campaign.utmCampaign ?? null,
        title: b.title,
        desktopImageUrl: b.desktopImageUrl,
        mobileImageUrl: b.mobileImageUrl,
        targetUrl: b.targetUrl,
        placement: b.placement,
        position: b.position,
        isActive: b.isActive,
        startsAt: b.startsAt ? b.startsAt.toISOString() : null,
        endsAt: b.endsAt ? b.endsAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
    };
  });

/**
 * Creates a new marketing campaign.
 */
export const createCampaign = campaignProcedure
  .input(CreateCampaignInputSchema)
  .output(CampaignMutationOutputSchema)
  .handler(async ({ input }) => {
    if (input.endsAt && input.endsAt < input.startsAt) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "End date must be greater than or equal to start date",
        data: { field: "endsAt", reason: "date_range_invalid" },
      });
    }

    try {
      const [inserted] = await db
        .insert(campaigns)
        .values({
          title: input.title.trim(),
          description: input.description?.trim() || null,
          status: input.status,
          startsAt: input.startsAt,
          endsAt: input.endsAt ?? null,
          budget: input.budget != null ? input.budget.toFixed(2) : null,
          utmSource: "shop_admin",
          utmCampaign: input.utmCampaign?.trim() || null,
        })
        .returning();

      return {
        id: inserted.id,
        title: inserted.title,
      };
    } catch (error) {
      return handleCampaignDbError(error);
    }
  });

/**
 * Updates an existing campaign.
 * Enforces date bounds check and guards utm_campaign from being modified if campaign has orders.
 */
export const updateCampaign = campaignProcedure
  .input(UpdateCampaignInputSchema)
  .output(CampaignMutationOutputSchema)
  .handler(async ({ input }) => {
    const rows = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, input.id))
      .limit(1);

    const existing = rows[0] as typeof campaigns.$inferSelect | undefined;
    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Campaign not found",
      });
    }

    // 1. Date bounds check against effective startsAt / endsAt
    const effectiveStartsAt = input.startsAt ?? existing.startsAt;
    const effectiveEndsAt =
      input.endsAt !== undefined ? input.endsAt : existing.endsAt;

    if (effectiveEndsAt && effectiveEndsAt < effectiveStartsAt) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "End date must be greater than or equal to start date",
        data: { field: "endsAt", reason: "date_range_invalid" },
      });
    }

    // 2. Immutability guard for utm_campaign when orders exist
    if (input.utmCampaign !== undefined) {
      const newUtm = input.utmCampaign?.trim() || null;
      if (newUtm !== existing.utmCampaign) {
        const [ordersCount] = await db
          .select({ count: count() })
          .from(orders)
          .where(
            and(
              eq(orders.campaignId, existing.id),
              sql`${orders.status} <> ${"cancelled"}`,
            ),
          );

        if (Number(ordersCount.count) > 0) {
          throw new ORPCError("CONFLICT", {
            status: 409,
            message:
              "Cannot modify utm_campaign on a campaign with existing attributed orders",
            data: {
              field: "utm_campaign",
              reason: "utm_campaign_locked",
            },
          });
        }
      }
    }

    try {
      const updateData: Partial<typeof campaigns.$inferInsert> = {};
      if (input.title !== undefined) updateData.title = input.title.trim();
      if (input.description !== undefined)
        updateData.description = input.description?.trim() || null;
      if (input.status !== undefined) updateData.status = input.status;
      if (input.startsAt !== undefined) updateData.startsAt = input.startsAt;
      if (input.endsAt !== undefined) updateData.endsAt = input.endsAt ?? null;
      if (input.budget !== undefined)
        updateData.budget =
          input.budget != null ? input.budget.toFixed(2) : null;
      if (input.utmCampaign !== undefined)
        updateData.utmCampaign = input.utmCampaign?.trim() || null;

      const [updated] = await db
        .update(campaigns)
        .set(updateData)
        .where(eq(campaigns.id, input.id))
        .returning();

      return {
        id: updated.id,
        title: updated.title,
      };
    } catch (error) {
      return handleCampaignDbError(error);
    }
  });

/**
 * Deletes a campaign.
 * Linked banners and orders are preserved with campaign_id = null via foreign key ON DELETE set null.
 */
export const deleteCampaign = campaignProcedure
  .input(DeleteCampaignInputSchema)
  .output(DeleteCampaignOutputSchema)
  .handler(async ({ input }) => {
    const rows = await db
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.id, input.id))
      .limit(1);

    const existing = rows[0] as { id: string } | undefined;
    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Campaign not found",
      });
    }

    await db.delete(campaigns).where(eq(campaigns.id, input.id));

    return {
      success: true,
      id: input.id,
    };
  });

/**
 * Lists promotional banners filtered by placement and active status.
 */
export const listBanners = campaignProcedure
  .input(ListBannersInputSchema)
  .output(ListBannersOutputSchema)
  .handler(async ({ input }) => {
    const conditions = [];

    if (input.campaignId !== undefined) {
      if (input.campaignId === null) {
        conditions.push(isNull(campaignBanners.campaignId));
      } else {
        conditions.push(eq(campaignBanners.campaignId, input.campaignId));
      }
    }

    if (input.placement) {
      conditions.push(eq(campaignBanners.placement, input.placement));
    }

    if (input.isActive !== undefined) {
      conditions.push(eq(campaignBanners.isActive, input.isActive));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const rows = await db
      .select({
        ...getTableColumns(campaignBanners),
        campaignUtm: campaigns.utmCampaign,
      })
      .from(campaignBanners)
      .leftJoin(campaigns, eq(campaignBanners.campaignId, campaigns.id))
      .where(whereClause)
      .orderBy(asc(campaignBanners.position), asc(campaignBanners.createdAt));

    return {
      items: rows.map((b) => ({
        id: b.id,
        campaignId: b.campaignId,
        campaignUtm: b.campaignUtm ?? null,
        title: b.title,
        desktopImageUrl: b.desktopImageUrl,
        mobileImageUrl: b.mobileImageUrl,
        targetUrl: b.targetUrl,
        placement: b.placement,
        position: b.position,
        isActive: b.isActive,
        startsAt: b.startsAt ? b.startsAt.toISOString() : null,
        endsAt: b.endsAt ? b.endsAt.toISOString() : null,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
    };
  });

/**
 * Creates a promotional banner.
 */
export const createBanner = campaignProcedure
  .input(CreateBannerInputSchema)
  .output(BannerMutationOutputSchema)
  .handler(async ({ input }) => {
    if (input.startsAt && input.endsAt && input.endsAt < input.startsAt) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "End date must be greater than or equal to start date",
        data: { field: "endsAt", reason: "date_range_invalid" },
      });
    }

    if (input.campaignId) {
      const rows = await db
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(eq(campaigns.id, input.campaignId))
        .limit(1);

      const campaignExists = rows[0] as { id: string } | undefined;
      if (!campaignExists) {
        throw new ORPCError("NOT_FOUND", {
          message: "Referenced campaign not found",
        });
      }
    }

    try {
      const [inserted] = await db
        .insert(campaignBanners)
        .values({
          campaignId: input.campaignId ?? null,
          title: input.title.trim(),
          desktopImageUrl: input.desktopImageUrl.trim(),
          mobileImageUrl: input.mobileImageUrl?.trim() || null,
          targetUrl: input.targetUrl.trim(),
          placement: input.placement,
          position: input.position,
          isActive: input.isActive,
          startsAt: input.startsAt ?? null,
          endsAt: input.endsAt ?? null,
        })
        .returning();

      return {
        id: inserted.id,
        title: inserted.title,
      };
    } catch (error) {
      return handleCampaignDbError(error);
    }
  });

/**
 * Updates a promotional banner.
 */
export const updateBanner = campaignProcedure
  .input(UpdateBannerInputSchema)
  .output(BannerMutationOutputSchema)
  .handler(async ({ input }) => {
    const rows = await db
      .select()
      .from(campaignBanners)
      .where(eq(campaignBanners.id, input.id))
      .limit(1);

    const existing = rows[0] as typeof campaignBanners.$inferSelect | undefined;
    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Banner not found",
      });
    }

    const effectiveStartsAt =
      input.startsAt !== undefined ? input.startsAt : existing.startsAt;
    const effectiveEndsAt =
      input.endsAt !== undefined ? input.endsAt : existing.endsAt;

    if (
      effectiveStartsAt &&
      effectiveEndsAt &&
      effectiveEndsAt < effectiveStartsAt
    ) {
      throw new ORPCError("UNPROCESSABLE_CONTENT", {
        status: 422,
        message: "End date must be greater than or equal to start date",
        data: { field: "endsAt", reason: "date_range_invalid" },
      });
    }

    if (input.campaignId) {
      const campaignRows = await db
        .select({ id: campaigns.id })
        .from(campaigns)
        .where(eq(campaigns.id, input.campaignId))
        .limit(1);

      const campaignExists = campaignRows[0] as { id: string } | undefined;
      if (!campaignExists) {
        throw new ORPCError("NOT_FOUND", {
          message: "Referenced campaign not found",
        });
      }
    }

    try {
      const updateData: Partial<typeof campaignBanners.$inferInsert> = {};
      if (input.campaignId !== undefined)
        updateData.campaignId = input.campaignId ?? null;
      if (input.title !== undefined) updateData.title = input.title.trim();
      if (input.desktopImageUrl !== undefined)
        updateData.desktopImageUrl = input.desktopImageUrl.trim();
      if (input.mobileImageUrl !== undefined)
        updateData.mobileImageUrl = input.mobileImageUrl?.trim() || null;
      if (input.targetUrl !== undefined)
        updateData.targetUrl = input.targetUrl.trim();
      if (input.placement !== undefined) updateData.placement = input.placement;
      if (input.position !== undefined) updateData.position = input.position;
      if (input.isActive !== undefined) updateData.isActive = input.isActive;
      if (input.startsAt !== undefined)
        updateData.startsAt = input.startsAt ?? null;
      if (input.endsAt !== undefined) updateData.endsAt = input.endsAt ?? null;

      const [updated] = await db
        .update(campaignBanners)
        .set(updateData)
        .where(eq(campaignBanners.id, input.id))
        .returning();

      return {
        id: updated.id,
        title: updated.title,
      };
    } catch (error) {
      return handleCampaignDbError(error);
    }
  });

/**
 * Deletes a promotional banner.
 */
export const deleteBanner = campaignProcedure
  .input(DeleteBannerInputSchema)
  .output(DeleteBannerOutputSchema)
  .handler(async ({ input }) => {
    const rows = await db
      .select({ id: campaignBanners.id })
      .from(campaignBanners)
      .where(eq(campaignBanners.id, input.id))
      .limit(1);

    const existing = rows[0] as { id: string } | undefined;
    if (!existing) {
      throw new ORPCError("NOT_FOUND", {
        message: "Banner not found",
      });
    }

    await db.delete(campaignBanners).where(eq(campaignBanners.id, input.id));

    return {
      success: true,
      id: input.id,
    };
  });

/**
 * Atomically reorders banners across array of banner IDs.
 */
export const reorderBanners = campaignProcedure
  .input(ReorderBannersInputSchema)
  .output(ReorderBannersOutputSchema)
  .handler(async ({ input }) => {
    await db.transaction(async (tx) => {
      for (const item of input.items) {
        const updatedList = await tx
          .update(campaignBanners)
          .set({ position: item.position })
          .where(eq(campaignBanners.id, item.id))
          .returning({ id: campaignBanners.id });

        if (updatedList.length === 0) {
          throw new ORPCError("NOT_FOUND", {
            message: `Banner with id ${item.id} not found`,
          });
        }
      }
    });

    return { success: true };
  });

export const campaignsRouter = {
  list: listCampaigns,
  get: getCampaign,
  create: createCampaign,
  update: updateCampaign,
  delete: deleteCampaign,
  listBanners,
  createBanner,
  updateBanner,
  deleteBanner,
  reorderBanners,
};
