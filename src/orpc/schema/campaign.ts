import { z } from "zod";

export const CampaignStatusSchema = z.enum([
  "draft",
  "scheduled",
  "active",
  "ended",
]);
export type CampaignStatus = z.infer<typeof CampaignStatusSchema>;

export const BannerPlacementSchema = z.enum([
  "home_hero",
  "category_top",
  "cart_drawer",
]);
export type BannerPlacement = z.infer<typeof BannerPlacementSchema>;

export const CampaignBannerSchema = z.object({
  id: z.string().uuid(),
  campaignId: z.string().uuid().nullable().optional(),
  campaignUtm: z.string().nullable(),
  title: z.string().min(1),
  desktopImageUrl: z.string().url(),
  mobileImageUrl: z.string().url().nullable().optional(),
  targetUrl: z.string().min(1),
  placement: BannerPlacementSchema,
  position: z.number().int().min(0),
  isActive: z.boolean(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CampaignBanner = z.infer<typeof CampaignBannerSchema>;

export const CampaignSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).max(255),
  description: z.string().nullable().optional(),
  status: CampaignStatusSchema,
  startsAt: z.string(),
  endsAt: z.string().nullable().optional(),
  budget: z.string().nullable().optional(),
  utmSource: z.string(),
  utmCampaign: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Campaign = z.infer<typeof CampaignSchema>;

export const CampaignListItemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1),
  status: CampaignStatusSchema,
  startsAt: z.string(),
  endsAt: z.string().nullable().optional(),
  budget: z.string().nullable().optional(),
  utmSource: z.string(),
  utmCampaign: z.string().nullable().optional(),
  attributedOrders: z.number().int().min(0),
  revenueGenerated: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CampaignListItem = z.infer<typeof CampaignListItemSchema>;

export const ListCampaignsInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  q: z.string().optional(),
  status: z
    .enum(["all", "draft", "scheduled", "active", "ended"])
    .default("all"),
  sortBy: z
    .enum([
      "created_at",
      "starts_at",
      "title",
      "budget",
      "attributed_orders",
      "revenue_generated",
    ])
    .default("created_at"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});
export type ListCampaignsInput = z.infer<typeof ListCampaignsInputSchema>;

export const ListCampaignsOutputSchema = z.object({
  items: z.array(CampaignListItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalPages: z.number().int().min(1),
});
export type ListCampaignsOutput = z.infer<typeof ListCampaignsOutputSchema>;

export const GetCampaignInputSchema = z.object({
  id: z.string().uuid(),
});
export type GetCampaignInput = z.infer<typeof GetCampaignInputSchema>;

export const GetCampaignOutputSchema = CampaignSchema.extend({
  banners: z.array(CampaignBannerSchema),
});
export type GetCampaignOutput = z.infer<typeof GetCampaignOutputSchema>;

/**
 * Strict calendar date parser with component round-trip validation.
 *
 * Verifies that the string matches a supported ISO 8601 or datetime-local format
 * and that the calendar components are valid (e.g. rejects 2026-02-30, 2026-02-29, 2026-04-31)
 * without allowing native Date to silently roll over into the following month.
 */
export const parseStrictCalendarDate = (val: unknown): Date | null => {
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val;
  }
  if (typeof val !== "string") {
    return null;
  }
  const s = val.trim();
  if (s === "") {
    return null;
  }

  // Matches YYYY-MM-DD followed by optional time and optional timezone
  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      s,
    );
  if (!match) {
    return null;
  }

  const [, yStr, mStr, dStr, hStr = "0", minStr = "0", sStr = "0"] = match;
  const y = +yStr;
  const m = +mStr;
  const d = +dStr;
  const h = +hStr;
  const min = +minStr;
  const sec = +sStr;

  if (m < 1 || m > 12) return null;
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (d < 1 || d > daysInMonth) return null;

  if (h < 0 || h > 23 || min < 0 || min > 59 || sec < 0 || sec > 59)
    return null;

  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;

  return parsed;
};

export const StrictDateSchema = z
  .union([z.date(), z.string()])
  .superRefine((val, ctx) => {
    if (val instanceof Date) {
      if (Number.isNaN(val.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid date format or calendar date does not exist",
          params: { code: "invalid_datetime" },
        });
      }
      return;
    }
    const parsed = parseStrictCalendarDate(val);
    if (!parsed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid date format or calendar date does not exist",
        params: { code: "invalid_datetime" },
      });
    }
  })
  .transform((val) => {
    if (val instanceof Date) return val;
    const parsed = parseStrictCalendarDate(val);
    return parsed ?? new Date(NaN);
  });

export const CreateCampaignInputSchema = z
  .object({
    title: z.string().min(1, "Title is required").max(255),
    description: z.string().optional().nullable(),
    status: CampaignStatusSchema.default("draft"),
    startsAt: StrictDateSchema,
    endsAt: StrictDateSchema.optional().nullable(),
    budget: z.number().min(0, "Budget must be >= 0").optional().nullable(),
    utmCampaign: z.string().max(100).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.endsAt && data.endsAt < data.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date must be greater than or equal to start date",
        path: ["endsAt"],
        params: { code: "date_range_invalid" },
      });
    }
  });
export type CreateCampaignInput = z.infer<typeof CreateCampaignInputSchema>;

export const UpdateCampaignInputSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string().min(1, "Title is required").max(255).optional(),
    description: z.string().optional().nullable(),
    status: CampaignStatusSchema.optional(),
    startsAt: StrictDateSchema.optional(),
    endsAt: StrictDateSchema.optional().nullable(),
    budget: z.number().min(0, "Budget must be >= 0").optional().nullable(),
    utmCampaign: z.string().max(100).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt && data.endsAt < data.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date must be greater than or equal to start date",
        path: ["endsAt"],
        params: { code: "date_range_invalid" },
      });
    }
  });
export type UpdateCampaignInput = z.infer<typeof UpdateCampaignInputSchema>;

export const DeleteCampaignInputSchema = z.object({
  id: z.string().uuid(),
});
export type DeleteCampaignInput = z.infer<typeof DeleteCampaignInputSchema>;

export const DeleteCampaignOutputSchema = z.object({
  success: z.boolean(),
  id: z.string().uuid(),
});
export type DeleteCampaignOutput = z.infer<typeof DeleteCampaignOutputSchema>;

export const CampaignMutationOutputSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
});
export type CampaignMutationOutput = z.infer<
  typeof CampaignMutationOutputSchema
>;

export const ListBannersInputSchema = z.object({
  campaignId: z.string().uuid().optional().nullable(),
  placement: BannerPlacementSchema.optional(),
  isActive: z.boolean().optional(),
});
export type ListBannersInput = z.infer<typeof ListBannersInputSchema>;

export const ListBannersOutputSchema = z.object({
  items: z.array(CampaignBannerSchema),
});
export type ListBannersOutput = z.infer<typeof ListBannersOutputSchema>;

export const CreateBannerInputSchema = z
  .object({
    campaignId: z.string().uuid().optional().nullable(),
    title: z.string().min(1, "Title is required").max(255),
    desktopImageUrl: z.string().url("Valid desktop image URL is required"),
    mobileImageUrl: z
      .string()
      .url("Valid mobile image URL is required")
      .optional()
      .nullable(),
    targetUrl: z.string().min(1, "Target URL is required"),
    placement: BannerPlacementSchema,
    position: z.number().int().min(0).default(0),
    isActive: z.boolean().default(true),
    startsAt: StrictDateSchema.optional().nullable(),
    endsAt: StrictDateSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt && data.endsAt < data.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date must be greater than or equal to start date",
        path: ["endsAt"],
        params: { code: "date_range_invalid" },
      });
    }
  });
export type CreateBannerInput = z.infer<typeof CreateBannerInputSchema>;

export const UpdateBannerInputSchema = z
  .object({
    id: z.string().uuid(),
    campaignId: z.string().uuid().optional().nullable(),
    title: z.string().min(1).max(255).optional(),
    desktopImageUrl: z.string().url().optional(),
    mobileImageUrl: z.string().url().optional().nullable(),
    targetUrl: z.string().min(1).optional(),
    placement: BannerPlacementSchema.optional(),
    position: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    startsAt: StrictDateSchema.optional().nullable(),
    endsAt: StrictDateSchema.optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.startsAt && data.endsAt && data.endsAt < data.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "End date must be greater than or equal to start date",
        path: ["endsAt"],
        params: { code: "date_range_invalid" },
      });
    }
  });
export type UpdateBannerInput = z.infer<typeof UpdateBannerInputSchema>;

export const DeleteBannerInputSchema = z.object({
  id: z.string().uuid(),
});
export type DeleteBannerInput = z.infer<typeof DeleteBannerInputSchema>;

export const DeleteBannerOutputSchema = z.object({
  success: z.boolean(),
  id: z.string().uuid(),
});
export type DeleteBannerOutput = z.infer<typeof DeleteBannerOutputSchema>;

export const BannerMutationOutputSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
});
export type BannerMutationOutput = z.infer<typeof BannerMutationOutputSchema>;

export const ReorderBannersInputSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        position: z.number().int().min(0),
      }),
    )
    .min(1, "At least one banner must be specified for reordering"),
});
export type ReorderBannersInput = z.infer<typeof ReorderBannersInputSchema>;

export const ReorderBannersOutputSchema = z.object({
  success: z.boolean(),
});
export type ReorderBannersOutput = z.infer<typeof ReorderBannersOutputSchema>;
