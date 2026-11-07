import { and, desc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  inventoryLevels,
  locations,
  orderItems,
  orderRefunds,
  orders,
  productMedia,
  products,
  productVariants,
} from "@/db/schema.ts";
import { resolveDateWindow, shiftDateString } from "@/orpc/date-window.ts";
import { requireFinancialView, requireModule } from "@/orpc/procedure.ts";
import {
  dashboardSearchSchema,
  dashboardSummaryOutputSchema,
  opsSummaryOutputSchema,
} from "@/orpc/schema/dashboard.ts";
import type { DashboardLowStockItem } from "@/orpc/schema/dashboard.ts";

/**
 * Helper to fetch count of unfulfilled orders needing fulfillment attention.
 */
const getPendingFulfillmentCount = async (): Promise<number> => {
  const res = await db
    .select({
      count: sql<number>`COUNT(*)::int`.as("count"),
    })
    .from(orders)
    .where(
      and(
        eq(orders.fulfillmentStatus, "unfulfilled"),
        ne(orders.status, "cancelled"),
      ),
    );
  return res[0]?.count ?? 0;
};

/**
 * Helper to fetch up to 10 active product variants with total available stock <= 5.
 */
const getLowStockItems = async (): Promise<DashboardLowStockItem[]> => {
  const rows = await db
    .select({
      variantId: productVariants.id,
      productId: products.id,
      productTitle: products.title,
      variantTitle: productVariants.title,
      sku: productVariants.sku,
      inventoryQuantity:
        sql<number>`COALESCE(SUM(${inventoryLevels.quantity}), 0)::int`.as(
          "inventory_quantity",
        ),
      locationName: sql<string | null>`MAX(${locations.name})`.as(
        "location_name",
      ),
      locationId: sql<string | null>`MAX(${locations.id}::text)`.as(
        "location_id",
      ),
      imageUrl: sql<string | null>`MAX(${productMedia.url})`.as("image_url"),
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .leftJoin(
      inventoryLevels,
      eq(inventoryLevels.variantId, productVariants.id),
    )
    .leftJoin(locations, eq(locations.id, inventoryLevels.locationId))
    .leftJoin(
      productMedia,
      and(
        eq(productMedia.productId, products.id),
        eq(productMedia.position, 0),
      ),
    )
    .where(eq(products.status, "active"))
    .groupBy(
      productVariants.id,
      products.id,
      products.title,
      productVariants.title,
      productVariants.sku,
    )
    .having(sql`COALESCE(SUM(${inventoryLevels.quantity}), 0) <= 5`)
    .orderBy(
      sql`COALESCE(SUM(${inventoryLevels.quantity}), 0) ASC`,
      products.title,
    )
    .limit(10);

  return rows.map((r) => ({
    variantId: r.variantId,
    productId: r.productId,
    productTitle: r.productTitle,
    variantTitle: r.variantTitle,
    sku: r.sku,
    inventoryQuantity: r.inventoryQuantity,
    locationName: r.locationName,
    locationId: r.locationId,
    imageUrl: r.imageUrl,
  }));
};

/**
 * Generates continuous time-series buckets for the chart (hourly if today, daily otherwise).
 */
const buildContinuousBuckets = (
  fromStr: string,
  toStr: string,
  step: "hour" | "day",
): { key: string; label: string; date: string }[] => {
  const buckets: { key: string; label: string; date: string }[] = [];

  if (step === "hour") {
    // 24 hours for the given day
    for (let h = 0; h < 24; h++) {
      const hh = h.toString().padStart(2, "0");
      const key = `${fromStr}T${hh}:00:00`;
      buckets.push({
        key: `${fromStr} ${hh}`,
        label: `${hh}:00`,
        date: key,
      });
    }
  } else {
    // Daily buckets from fromStr to toStr
    let current = fromStr;
    while (current <= toStr) {
      const [, m, d] = current.split("-");
      buckets.push({
        key: current,
        label: `${d}/${m}`,
        date: `${current}T00:00:00`,
      });
      current = shiftDateString(current, 1);
    }
  }

  return buckets;
};

/**
 * dashboard.summary: Full dashboard payload for Owner and Manager.
 * Protected by requireFinancialView. Chặn 403 đối với fulfillment và marketing.
 * Aggregates KPI & trend metrics in O(1) query using DATE_TRUNC (zero N+1 for 30d period).
 */
export const summary = requireFinancialView
  .input(dashboardSearchSchema)
  .output(dashboardSummaryOutputSchema)
  .handler(async ({ input, context }) => {
    const timezone = context.store.timezone;
    const window = resolveDateWindow({
      period: input.period,
      from: input.from,
      to: input.to,
      timezone,
    });

    const step = window.step;
    const stepLiteral = sql.raw(`'${step}'`);
    const tzLiteral = sql.raw(`'${window.timezone.replace(/'/g, "''")}'`);
    const dateTruncExpr = sql`DATE_TRUNC(${stepLiteral}, ${orders.createdAt} AT TIME ZONE ${tzLiteral})`;
    const labelFormat = step === "hour" ? "HH24:00" : "DD/MM";
    const dateKeyFormat = step === "hour" ? "YYYY-MM-DD HH24" : "YYYY-MM-DD";

    // Subquery aggregating refunds per order to avoid multi-row fan-out
    const refundSubquery = db
      .select({
        orderId: orderRefunds.orderId,
        totalRefunded:
          sql<string>`COALESCE(SUM(${orderRefunds.amount}), 0.00)`.as(
            "total_refunded",
          ),
      })
      .from(orderRefunds)
      .groupBy(orderRefunds.orderId)
      .as("ref_sub");

    // 1. Consolidated KPI & Trend aggregation query in a SINGLE SQL statement
    const trendRows = await db
      .select({
        bucketKey: sql<string>`to_char(${dateTruncExpr}, ${dateKeyFormat})`.as(
          "bucket_key",
        ),
        bucketDate:
          sql<string>`to_char(${dateTruncExpr}, 'YYYY-MM-DD"T"HH24:MI:SS')`.as(
            "bucket_date",
          ),
        label: sql<string>`to_char(${dateTruncExpr}, ${labelFormat})`.as(
          "bucket_label",
        ),
        grossSales:
          sql<string>`COALESCE(SUM(${orders.totalPrice}), 0.00)::text`.as(
            "gross_sales",
          ),
        orderCount: sql<number>`COUNT(${orders.id})::int`.as("order_count"),
        totalRefunded:
          sql<string>`COALESCE(SUM(${refundSubquery.totalRefunded}), 0.00)::text`.as(
            "total_refunded",
          ),
      })
      .from(orders)
      .leftJoin(refundSubquery, eq(refundSubquery.orderId, orders.id))
      .where(
        and(
          ne(orders.status, "cancelled"),
          window.buildSqlCondition(orders.createdAt),
        ),
      )
      .groupBy(dateTruncExpr)
      .orderBy(dateTruncExpr);

    // Calculate aggregated totals from the single-pass query
    let grossSalesSum = 0;
    let netSalesSum = 0;
    let totalOrdersSum = 0;

    const rowMap = new Map<
      string,
      {
        grossSales: number;
        netSales: number;
        orderCount: number;
        date: string;
        label: string;
      }
    >();

    for (const r of trendRows) {
      const g = Math.round(parseFloat(r.grossSales) * 100) / 100 || 0;
      const ref = Math.round(parseFloat(r.totalRefunded) * 100) / 100 || 0;
      const net = Math.max(0, Math.round((g - ref) * 100) / 100);
      const count = r.orderCount || 0;

      grossSalesSum += g;
      netSalesSum += net;
      totalOrdersSum += count;

      rowMap.set(r.bucketKey, {
        grossSales: g,
        netSales: net,
        orderCount: count,
        date: r.bucketDate,
        label: r.label,
      });
    }

    grossSalesSum = Math.round(grossSalesSum * 100) / 100;
    netSalesSum = Math.round(netSalesSum * 100) / 100;
    const aov =
      totalOrdersSum > 0
        ? Math.round((grossSalesSum / totalOrdersSum) * 100) / 100
        : 0;

    // Fill gapless continuous series for chart rendering
    const continuousBuckets = buildContinuousBuckets(
      window.fromStr,
      window.toStr,
      window.step,
    );
    const salesTrend = continuousBuckets.map((b) => {
      const found = rowMap.get(b.key);
      if (found) {
        return {
          date: found.date,
          label: found.label,
          grossSales: found.grossSales,
          netSales: found.netSales,
          orderCount: found.orderCount,
        };
      }
      return {
        date: b.date,
        label: b.label,
        grossSales: 0,
        netSales: 0,
        orderCount: 0,
      };
    });

    // 2. Pending fulfillment orders
    const pendingFulfillment = await getPendingFulfillmentCount();

    // 3. Low stock inventory watchlist
    const lowStockItems = await getLowStockItems();

    // 4. Incoming recent orders (top 5)
    const recentOrderRows = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        createdAt: orders.createdAt,
        status: orders.status,
        financialStatus: orders.financialStatus,
        fulfillmentStatus: orders.fulfillmentStatus,
        customerName: orders.customerName,
        customerPhone: orders.customerPhone,
        customerEmail: orders.customerEmail,
        totalPrice: orders.totalPrice,
        itemCount: sql<number>`COALESCE(COUNT(${orderItems.id}), 0)::int`.as(
          "item_count",
        ),
      })
      .from(orders)
      .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(ne(orders.status, "cancelled"))
      .groupBy(orders.id)
      .orderBy(desc(orders.createdAt))
      .limit(5);

    const recentOrders = recentOrderRows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      createdAt: o.createdAt.toISOString(),
      status: o.status,
      financialStatus: o.financialStatus,
      fulfillmentStatus: o.fulfillmentStatus,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: o.customerEmail,
      itemCount: o.itemCount,
      totalPrice: o.totalPrice,
    }));

    // 5. Top selling products by volume and revenue in the selected period
    const topProductRows = await db
      .select({
        variantId: orderItems.variantId,
        productId: productVariants.productId,
        productTitle: orderItems.productTitle,
        variantTitle: orderItems.variantTitle,
        sku: orderItems.sku,
        unitsSold:
          sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`.as(
            "units_sold",
          ),
        totalRevenue:
          sql<string>`round(COALESCE(SUM(${orderItems.quantity} * ${orderItems.unitPrice} - ${orderItems.totalDiscount}), 0.00), 2)::text`.as(
            "total_revenue",
          ),
        imageUrl: sql<string | null>`MAX(${productMedia.url})`.as("image_url"),
      })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .leftJoin(
        productMedia,
        and(
          eq(productMedia.productId, productVariants.productId),
          eq(productMedia.position, 0),
        ),
      )
      .where(
        and(
          ne(orders.status, "cancelled"),
          window.buildSqlCondition(orders.createdAt),
        ),
      )
      .groupBy(
        orderItems.variantId,
        productVariants.productId,
        orderItems.productTitle,
        orderItems.variantTitle,
        orderItems.sku,
      )
      .orderBy(
        desc(sql`COALESCE(SUM(${orderItems.quantity}), 0)`),
        desc(
          sql`COALESCE(SUM(${orderItems.quantity} * ${orderItems.unitPrice} - ${orderItems.totalDiscount}), 0)`,
        ),
      )
      .limit(5);

    const topProducts = topProductRows.map((p) => ({
      variantId: p.variantId,
      productId: p.productId ?? p.variantId,
      productTitle: p.productTitle,
      variantTitle: p.variantTitle,
      sku: p.sku,
      unitsSold: p.unitsSold,
      totalRevenue: parseFloat(p.totalRevenue) || 0,
      imageUrl: p.imageUrl,
    }));

    return {
      grossSales: grossSalesSum,
      netSales: netSalesSum,
      totalOrders: totalOrdersSum,
      aov,
      pendingFulfillment,
      salesTrend,
      lowStockItems,
      recentOrders,
      topProducts,
    };
  });

/**
 * dashboard.opsSummary: Dedicated operations summary for Fulfillment & Marketing roles.
 * Protected by requireModule("dashboard").
 * Response strictly contains ONLY { pendingFulfillment, lowStockItems, totalOrders }.
 * Zero financial, monetary, or revenue data in schema or payload.
 */
export const opsSummary = requireModule("dashboard")
  .input(dashboardSearchSchema)
  .output(opsSummaryOutputSchema)
  .handler(async ({ input, context }) => {
    const timezone = context.store.timezone;
    const window = resolveDateWindow({
      period: input.period,
      from: input.from,
      to: input.to,
      timezone,
    });

    // 1. Total orders count in the selected period (non-cancelled)
    const totalOrdersRes = await db
      .select({
        count: sql<number>`COUNT(*)::int`.as("count"),
      })
      .from(orders)
      .where(
        and(
          ne(orders.status, "cancelled"),
          window.buildSqlCondition(orders.createdAt),
        ),
      );
    const totalOrders = totalOrdersRes[0]?.count ?? 0;

    // 2. Pending fulfillment orders count
    const pendingFulfillment = await getPendingFulfillmentCount();

    // 3. Low stock inventory watchlist
    const lowStockItems = await getLowStockItems();

    return {
      pendingFulfillment,
      lowStockItems,
      totalOrders,
    };
  });

export const dashboardRouter = {
  summary,
  opsSummary,
};
