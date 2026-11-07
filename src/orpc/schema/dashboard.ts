import { z } from "zod";

export const dashboardSearchSchema = z
  .object({
    period: z.enum(["today", "7d", "30d", "custom"]).default("7d"),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (expected YYYY-MM-DD)")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.period === "custom") {
      if (!data.from || !data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Both from and to are required when period is custom",
          params: { code: "period_range_required" },
        });
        return;
      }
      if (data.from > data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "from date must be less than or equal to to date",
          params: { code: "period_range_invalid" },
        });
        return;
      }
      const fromDate = new Date(`${data.from}T00:00:00Z`);
      const toDate = new Date(`${data.to}T00:00:00Z`);
      const diffDays = Math.round(
        (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (diffDays > 366) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Date range cannot exceed 366 days",
          params: { code: "period_range_too_wide" },
        });
      }
    }
  })
  .transform((data) => {
    if (data.period !== "custom") {
      return {
        period: data.period,
        from: undefined,
        to: undefined,
      };
    }
    return data;
  });

export type DashboardSearchInput = z.infer<typeof dashboardSearchSchema>;

export const dashboardSalesTrendItemSchema = z.object({
  date: z.string(),
  label: z.string(),
  grossSales: z.number().min(0),
  netSales: z.number().min(0),
  orderCount: z.number().int().min(0),
});
export type DashboardSalesTrendItem = z.infer<
  typeof dashboardSalesTrendItemSchema
>;

export const dashboardLowStockItemSchema = z.object({
  variantId: z.string().uuid(),
  productId: z.string().uuid(),
  productTitle: z.string(),
  variantTitle: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  inventoryQuantity: z.number().int(),
  locationName: z.string().nullable().optional(),
  locationId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
});
export type DashboardLowStockItem = z.infer<typeof dashboardLowStockItemSchema>;

export const dashboardRecentOrderSchema = z.object({
  id: z.string().uuid(),
  orderNumber: z.string(),
  createdAt: z.string(),
  status: z.string(),
  financialStatus: z.string(),
  fulfillmentStatus: z.string(),
  customerName: z.string(),
  customerPhone: z.string().nullable().optional(),
  customerEmail: z.string().nullable().optional(),
  itemCount: z.number().int().min(0),
  totalPrice: z.string(),
});
export type DashboardRecentOrder = z.infer<typeof dashboardRecentOrderSchema>;

export const dashboardTopProductSchema = z.object({
  variantId: z.string().uuid(),
  productId: z.string().uuid(),
  productTitle: z.string(),
  variantTitle: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  unitsSold: z.number().int().min(0),
  totalRevenue: z.number().min(0),
  imageUrl: z.string().nullable().optional(),
});
export type DashboardTopProduct = z.infer<typeof dashboardTopProductSchema>;

/**
 * Full dashboard summary schema for Owner & Manager roles.
 * Protected by requireFinancialView.
 */
export const dashboardSummaryOutputSchema = z.object({
  grossSales: z.number().min(0),
  netSales: z.number().min(0),
  totalOrders: z.number().int().min(0),
  aov: z.number().min(0),
  pendingFulfillment: z.number().int().min(0),
  salesTrend: z.array(dashboardSalesTrendItemSchema),
  lowStockItems: z.array(dashboardLowStockItemSchema),
  recentOrders: z.array(dashboardRecentOrderSchema),
  topProducts: z.array(dashboardTopProductSchema),
});
export type DashboardSummaryOutput = z.infer<
  typeof dashboardSummaryOutputSchema
>;

/**
 * Dedicated operations summary schema for Fulfillment & Marketing roles.
 * Protected by requireModule("dashboard").
 * Type-level exclusion of any monetary, revenue, or financial properties.
 */
export const opsSummaryOutputSchema = z.object({
  pendingFulfillment: z.number().int().min(0),
  lowStockItems: z.array(dashboardLowStockItemSchema),
  totalOrders: z.number().int().min(0),
});
export type OpsSummaryOutput = z.infer<typeof opsSummaryOutputSchema>;
