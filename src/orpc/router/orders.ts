import { ORPCError } from "@orpc/server";
import { and, asc, count, desc, eq, gte, lte, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  customerAddresses,
  customers,
  discountUsageRecords,
  inventoryAdjustments,
  inventoryLevels,
  orderFulfillmentItems,
  orderFulfillments,
  orderItems,
  orderRefunds,
  orders,
  products,
  productVariants,
  shippingRates,
  taxRates,
} from "@/db/schema.ts";
import { recordAuditLog, runMutationTx } from "@/orpc/audit-helper.ts";
import { recomputeOrderDiscount } from "@/orpc/coupon-helper.ts";
import { handleOrderDbError } from "@/orpc/db-error.ts";
import { requireModule, requireOrderManage } from "@/orpc/procedure.ts";
import {
  matchShippingRates,
  sortShippingRates,
} from "@/orpc/router/shipping.ts";
import type { RateEvaluationItem } from "@/orpc/router/shipping.ts";
import { computeTaxBreakdown } from "@/orpc/router/tax.ts";
import {
  ArchiveOrderInputSchema,
  ArchiveOrderOutputSchema,
  CancelOrderInputSchema,
  CancelOrderOutputSchema,
  CreateOrderInputSchema,
  FulfillmentOutputSchema,
  FulfillOrderInputSchema,
  GetOrderInputSchema,
  ListOrdersInputSchema,
  ListOrdersOutputSchema,
  MarkOrderPaidInputSchema,
  OrderDetailSchema,
  RefundOrderInputSchema,
  RefundOrderOutputSchema,
} from "@/orpc/schema/order.ts";
import type {
  ArchiveOrderOutput,
  CancelOrderOutput,
  FulfillmentOutput,
  ListOrdersOutput,
  OrderDetail,
  RefundOrderOutput,
} from "@/orpc/schema/order.ts";
import { unaccentIlike } from "@/orpc/search.ts";

export const escapeLikePattern = (str: string): string =>
  str.replace(/[%_\\]/g, "\\$&");

/**
 * Lists orders with 3-axis status filtering, search across order number and customer snapshot,
 * date range filtering, and aggregated item count using correlated subquery with explicit table prefixes.
 */
export const listOrders = requireModule("orders")
  .input(ListOrdersInputSchema)
  .output(ListOrdersOutputSchema)
  .handler(async ({ input }): Promise<ListOrdersOutput> => {
    const {
      page,
      limit,
      status,
      financialStatus,
      fulfillmentStatus,
      q,
      dateRange,
    } = input;
    const offset = (page - 1) * limit;

    const conditions = [];

    if (status) {
      conditions.push(eq(orders.status, status));
    }

    if (financialStatus) {
      conditions.push(eq(orders.financialStatus, financialStatus));
    }

    if (fulfillmentStatus) {
      conditions.push(eq(orders.fulfillmentStatus, fulfillmentStatus));
    }

    if (q && q.trim()) {
      const pattern = `%${escapeLikePattern(q.trim())}%`;
      conditions.push(
        or(
          unaccentIlike(orders.orderNumber, pattern),
          unaccentIlike(orders.customerName, pattern),
          unaccentIlike(orders.customerEmail, pattern),
          unaccentIlike(orders.customerPhone, pattern),
        )!,
      );
    }

    if (dateRange?.from) {
      const fromDate = new Date(dateRange.from);
      if (!Number.isNaN(fromDate.getTime())) {
        conditions.push(gte(orders.createdAt, fromDate));
      }
    }

    if (dateRange?.to) {
      const toDate = new Date(dateRange.to);
      if (!Number.isNaN(toDate.getTime())) {
        conditions.push(lte(orders.createdAt, toDate));
      }
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRecord] = await db
      .select({ total: count() })
      .from(orders)
      .where(whereClause);

    const total = Number(totalRecord.total);
    const totalPages = Math.ceil(total / limit) || 1;

    // Correlated subquery for item count with explicit table prefixes
    const itemCountSql = sql<number>`coalesce((
      SELECT sum("order_items"."quantity")::int
      FROM "order_items"
      WHERE "order_items"."order_id" = "orders"."id"
    ), 0)`;

    const orderRows = await db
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
        itemCount: itemCountSql,
      })
      .from(orders)
      .where(whereClause)
      .orderBy(sql`${orders.createdAt} desc nulls last`)
      .limit(limit)
      .offset(offset);

    const items = orderRows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      createdAt: o.createdAt.toISOString(),
      status: o.status,
      financialStatus: o.financialStatus,
      fulfillmentStatus: o.fulfillmentStatus,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: o.customerEmail,
      itemCount: Number(o.itemCount),
      totalPrice: o.totalPrice,
    }));

    return {
      items,
      total,
      page,
      limit,
      totalPages,
    };
  });

/**
 * Retrieves complete order details including snapshot items, customer snapshot,
 * financials, and refunds.
 */
export const getOrder = requireModule("orders")
  .input(GetOrderInputSchema)
  .output(OrderDetailSchema)
  .handler(async ({ input }): Promise<OrderDetail> => {
    const order = await db.query.orders.findFirst({
      where: (table) => eq(table.id, input.id),
    });

    if (!order) {
      throw new ORPCError("NOT_FOUND", {
        message: "Order not found",
      });
    }

    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id))
      .orderBy(orderItems.createdAt);

    const refunds = await db
      .select()
      .from(orderRefunds)
      .where(eq(orderRefunds.orderId, order.id))
      .orderBy(orderRefunds.createdAt);

    const fulfillments = await db.query.orderFulfillments.findMany({
      where: (table) => eq(table.orderId, order.id),
      orderBy: (table) => asc(table.createdAt),
      with: {
        location: true,
        items: {
          orderBy: (table) => asc(table.createdAt),
        },
      },
    });

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerEmail: order.customerEmail,
      status: order.status,
      financialStatus: order.financialStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      currency: order.currency,
      subtotalPrice: order.subtotalPrice,
      totalDiscounts: order.totalDiscounts,
      totalTax: order.totalTax,
      totalShipping: order.totalShipping,
      shippingPrice: order.totalShipping,
      totalPrice: order.totalPrice,
      paymentMethod: order.paymentMethod,
      discountCode: order.discountCode,
      notes: order.notes,
      shippingAddress: order.shippingAddress,
      billingAddress: order.billingAddress,
      cancelReason: order.cancelReason,
      cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      items: items.map((it) => ({
        id: it.id,
        orderId: it.orderId,
        variantId: it.variantId,
        productTitle: it.productTitle,
        variantTitle: it.variantTitle,
        sku: it.sku,
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        fulfilledQuantity: it.fulfilledQuantity,
        totalDiscount: it.totalDiscount,
        createdAt: it.createdAt.toISOString(),
      })),
      refunds: refunds.map((r) => ({
        id: r.id,
        orderId: r.orderId,
        staffId: r.staffId,
        amount: r.amount,
        reason: r.reason,
        restocked: r.restocked,
        createdAt: r.createdAt.toISOString(),
      })),
      fulfillments: fulfillments.map((f) => ({
        id: f.id,
        status: f.status,
        trackingCompany: f.trackingCompany,
        trackingNumber: f.trackingNumber,
        locationId: f.locationId,
        locationName: f.location.name,
        createdAt: f.createdAt.toISOString(),
        items: f.items.map((it) => ({
          id: it.id,
          orderItemId: it.orderItemId,
          quantity: it.quantity,
          createdAt: it.createdAt.toISOString(),
        })),
      })),
    };
  });

/**
 * Creates an order, capturing immutable customer and product snapshots,
 * calculating financials, and inserting line items atomically in a transaction.
 */
export const createOrder = requireOrderManage
  .input(CreateOrderInputSchema)
  .output(OrderDetailSchema)
  .handler(async ({ input, context }): Promise<OrderDetail> => {
    try {
      return await db.transaction(async (tx) => {
        // 1. Verify customer
        const matchingCustomers = await tx
          .select()
          .from(customers)
          .where(eq(customers.id, input.customerId))
          .limit(1);

        if (matchingCustomers.length === 0) {
          throw new ORPCError("NOT_FOUND", {
            message: "Customer not found",
          });
        }
        const cust = matchingCustomers[0];

        // 2. Resolve customer snapshot fields
        const customerName =
          input.customerName?.trim() ||
          [cust.firstName, cust.lastName].filter(Boolean).join(" ") ||
          "Khách hàng";
        const customerPhone = input.customerPhone?.trim() || cust.phone || null;
        const customerEmail = input.customerEmail?.trim() || cust.email || null;

        // 3. Resolve shipping address, destinationCountry, and destinationProvince
        let shippingAddress = input.shippingAddress?.trim();
        let destinationCountry = "VN";
        let destinationProvince: string | null = null;

        const customerAddrRows = await tx
          .select()
          .from(customerAddresses)
          .where(eq(customerAddresses.customerId, cust.id))
          .orderBy(desc(customerAddresses.isDefault))
          .limit(1);

        if (customerAddrRows.length > 0) {
          const defaultAddr = customerAddrRows[0];
          if (!shippingAddress) {
            shippingAddress = [
              defaultAddr.addressLine1,
              defaultAddr.addressLine2,
              defaultAddr.city,
              defaultAddr.province,
              defaultAddr.country,
            ]
              .filter(Boolean)
              .join(", ");
          }
          if (defaultAddr.country) {
            destinationCountry = defaultAddr.country;
          }
          if (defaultAddr.province) {
            destinationProvince = defaultAddr.province;
          }
        }

        if (shippingAddress) {
          const parts = shippingAddress.split(",").map((p) => p.trim());
          const lastPart = parts[parts.length - 1];
          if (
            lastPart &&
            lastPart.length === 2 &&
            /^[a-zA-Z]{2}$/.test(lastPart)
          ) {
            destinationCountry = lastPart.toUpperCase();
          }
        }

        if (!shippingAddress) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: "Shipping address is required to create an order",
          });
        }

        // 4. Verify product variants & snapshot product info
        const variantIds = input.items.map((it) => it.variantId);
        const variantRows = await tx
          .select({
            id: productVariants.id,
            productId: productVariants.productId,
            sku: productVariants.sku,
            price: productVariants.price,
            weight: productVariants.weight,
            variantTitle: productVariants.title,
            productTitle: products.title,
            productStatus: products.status,
          })
          .from(productVariants)
          .innerJoin(products, eq(productVariants.productId, products.id))
          .where(sql`${productVariants.id} IN ${variantIds}`);

        const variantMap = new Map(variantRows.map((v) => [v.id, v]));

        for (const item of input.items) {
          if (!variantMap.has(item.variantId)) {
            throw new ORPCError("NOT_FOUND", {
              message: `Product variant '${item.variantId}' not found`,
            });
          }
        }

        // 5. Calculate financials strictly from catalog variant price (no client price override)
        let subtotal = 0;
        let totalWeightKg = 0;

        const hasMissingWeight = input.items.some(
          (item) => variantMap.get(item.variantId)?.weight === null,
        );

        const itemInserts = input.items.map((item) => {
          const v = variantMap.get(item.variantId)!;
          const unitPrice = Math.round(parseFloat(v.price) * 100) / 100;
          const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100;
          subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

          if (v.weight !== null) {
            totalWeightKg += Number(v.weight) * item.quantity;
          }

          return {
            variantId: v.id,
            productTitle: v.productTitle,
            variantTitle: v.variantTitle,
            sku: v.sku,
            quantity: item.quantity,
            fulfilledQuantity: 0,
            unitPrice: unitPrice.toFixed(2),
            totalDiscount: "0.00",
          };
        });

        const finalWeightKg = hasMissingWeight ? undefined : totalWeightKg;
        let totalDiscounts = 0;
        let appliedDiscountId: string | null = null;
        let appliedDiscountCode: string | null = null;
        let isFreeShippingDiscount = false;

        if (input.discountCode && input.discountCode.trim()) {
          const recomputeItems = input.items.map((item) => {
            const v = variantMap.get(item.variantId)!;
            return {
              variantId: v.id,
              productId: v.productId,
              unitPrice: Math.round(parseFloat(v.price) * 100) / 100,
              quantity: item.quantity,
            };
          });

          const discountResult = await recomputeOrderDiscount({
            tx,
            code: input.discountCode,
            items: recomputeItems,
            customerId: cust.id,
            customerEmail: customerEmail ?? undefined,
          });

          appliedDiscountId = discountResult.discount.id;
          appliedDiscountCode = discountResult.discount.code;
          if (discountResult.discount.type === "free_shipping") {
            isFreeShippingDiscount = true;
          } else {
            totalDiscounts = discountResult.totalDiscount;
            for (let i = 0; i < itemInserts.length; i++) {
              itemInserts[i].totalDiscount =
                discountResult.allocations[i].toFixed(2);
            }
          }
        }

        // 6. Automatic server-side Shipping Fee Calculation via Shipping Zones & Rates
        const countryCode = destinationCountry.toUpperCase();
        const allZones = await tx.query.shippingZones.findMany({
          with: {
            rates: {
              orderBy: [
                asc(shippingRates.price),
                desc(shippingRates.minValue),
                asc(shippingRates.createdAt),
                asc(shippingRates.id),
              ],
            },
          },
        });

        const matchingZones = allZones.filter((zone) =>
          zone.countries.map((c) => c.toUpperCase()).includes(countryCode),
        );

        if (matchingZones.length === 0) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: "No shipping rates found for destination country",
            data: { field: "shipping", reason: "no_rate" },
          });
        }

        const candidates: RateEvaluationItem[] = [];
        for (const zone of matchingZones) {
          for (const rate of zone.rates) {
            candidates.push({
              id: rate.id,
              name: rate.name,
              type: rate.type,
              price: Number(rate.price),
              minValue: rate.minValue != null ? Number(rate.minValue) : null,
              maxValue: rate.maxValue != null ? Number(rate.maxValue) : null,
              createdAt: rate.createdAt,
            });
          }
        }

        const { matchingRates, missingWeightEncountered } = matchShippingRates(
          candidates,
          {
            subtotal,
            weightKg: finalWeightKg,
            hasMissingWeight,
          },
        );

        if (matchingRates.length === 0) {
          if (missingWeightEncountered && hasMissingWeight) {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message: "Cart items contain variant with unspecified weight",
              data: { field: "shipping", reason: "missing_weight" },
            });
          }
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: "No shipping rate matches cart subtotal and weight",
            data: { field: "shipping", reason: "no_rate" },
          });
        }

        const sortedRates = sortShippingRates(matchingRates);
        const chosenRate = sortedRates[0];
        const rawShipping = chosenRate.price;
        const totalShipping = isFreeShippingDiscount ? 0 : rawShipping;

        // 7. Automatic server-side Tax Calculation via Regional Tax Rates
        const activeTaxRates = await tx.query.taxRates.findMany({
          where: eq(taxRates.isActive, true),
          orderBy: [asc(taxRates.country), asc(taxRates.name)],
        });

        const taxBreakdown = computeTaxBreakdown(
          activeTaxRates.map((t) => ({
            id: t.id,
            name: t.name,
            rate: Number(t.rate),
            country: t.country,
            province: t.province,
            isCompound: t.isCompound,
            isInclusive: t.isInclusive,
            isActive: t.isActive,
          })),
          {
            country: destinationCountry,
            province: destinationProvince,
            taxableAmount: subtotal,
          },
        );

        const totalTax = taxBreakdown.totalTax;
        let exclusiveTax = 0;
        for (const rate of taxBreakdown.appliedRates) {
          if (!rate.isInclusive) {
            exclusiveTax = Math.round((exclusiveTax + rate.amount) * 100) / 100;
          }
        }

        const totalPrice = Math.max(
          0,
          Math.round(
            (subtotal - totalDiscounts + totalShipping + exclusiveTax) * 100,
          ) / 100,
        );

        // 6. Insert Order (order_number auto-generated by order_number_seq default)
        const [insertedOrder] = await tx
          .insert(orders)
          .values({
            customerId: cust.id,
            customerName,
            customerPhone,
            customerEmail,
            status: "open",
            financialStatus: "pending",
            fulfillmentStatus: "unfulfilled",
            currency: input.currency,
            subtotalPrice: subtotal.toFixed(2),
            totalDiscounts: totalDiscounts.toFixed(2),
            totalTax: totalTax.toFixed(2),
            totalShipping: totalShipping.toFixed(2),
            totalPrice: totalPrice.toFixed(2),
            paymentMethod: input.paymentMethod,
            discountCode: appliedDiscountCode || null,
            notes: input.notes || null,
            shippingAddress,
            billingAddress: input.billingAddress || null,
          })
          .returning();

        // 7. Insert Order Items
        const insertedItems = await tx
          .insert(orderItems)
          .values(
            itemInserts.map((item) => ({
              orderId: insertedOrder.id,
              ...item,
            })),
          )
          .returning();

        if (appliedDiscountId) {
          const recordedDiscountAmount = isFreeShippingDiscount
            ? rawShipping
            : totalDiscounts;

          await tx.insert(discountUsageRecords).values({
            discountId: appliedDiscountId,
            customerId: cust.id,
            customerEmail,
            orderId: insertedOrder.id,
            amountSubtotal: subtotal.toFixed(2),
            amountDiscounted: recordedDiscountAmount.toFixed(2),
          });
        }

        await recordAuditLog({
          tx,
          context,
          action: "order.create",
          entityType: "order",
          entityId: insertedOrder.id,
          newValues: {
            orderNumber: insertedOrder.orderNumber,
            customerId: insertedOrder.customerId,
            totalPrice: insertedOrder.totalPrice,
            totalDiscounts: insertedOrder.totalDiscounts,
            discountCode: insertedOrder.discountCode,
            status: insertedOrder.status,
            financialStatus: insertedOrder.financialStatus,
            fulfillmentStatus: insertedOrder.fulfillmentStatus,
          },
        });

        return {
          id: insertedOrder.id,
          orderNumber: insertedOrder.orderNumber,
          customerId: insertedOrder.customerId,
          customerName: insertedOrder.customerName,
          customerPhone: insertedOrder.customerPhone,
          customerEmail: insertedOrder.customerEmail,
          status: insertedOrder.status,
          financialStatus: insertedOrder.financialStatus,
          fulfillmentStatus: insertedOrder.fulfillmentStatus,
          currency: insertedOrder.currency,
          subtotalPrice: insertedOrder.subtotalPrice,
          totalDiscounts: insertedOrder.totalDiscounts,
          totalTax: insertedOrder.totalTax,
          totalShipping: insertedOrder.totalShipping,
          shippingPrice: insertedOrder.totalShipping,
          totalPrice: insertedOrder.totalPrice,
          paymentMethod: insertedOrder.paymentMethod,
          discountCode: insertedOrder.discountCode,
          notes: insertedOrder.notes,
          shippingAddress: insertedOrder.shippingAddress,
          billingAddress: insertedOrder.billingAddress,
          cancelReason: insertedOrder.cancelReason,
          cancelledAt: null,
          createdAt: insertedOrder.createdAt.toISOString(),
          updatedAt: insertedOrder.updatedAt.toISOString(),
          items: insertedItems.map((it) => ({
            id: it.id,
            orderId: it.orderId,
            variantId: it.variantId,
            productTitle: it.productTitle,
            variantTitle: it.variantTitle,
            sku: it.sku,
            unitPrice: it.unitPrice,
            quantity: it.quantity,
            fulfilledQuantity: it.fulfilledQuantity,
            totalDiscount: it.totalDiscount,
            createdAt: it.createdAt.toISOString(),
          })),
          refunds: [],
          fulfillments: [],
        };
      });
    } catch (error) {
      return handleOrderDbError(error);
    }
  });

/**
 * Transitions an order's financial_status to 'paid'.
 * Precondition: status == 'open' AND financial_status == 'pending'.
 * Throws structured INVALID_STATE_TRANSITION (400) if violation occurs.
 */
export const markOrderPaid = requireOrderManage
  .input(MarkOrderPaidInputSchema)
  .output(OrderDetailSchema)
  .handler(async ({ input, context }): Promise<OrderDetail> => {
    return await runMutationTx(async (tx) => {
      const order = await tx.query.orders.findFirst({
        where: (table) => eq(table.id, input.orderId),
      });

      if (!order) {
        throw new ORPCError("NOT_FOUND", {
          message: "Order not found",
        });
      }

      if (order.status !== "open" || order.financialStatus !== "pending") {
        throw new ORPCError("INVALID_STATE_TRANSITION", {
          status: 400,
          message: `Cannot mark order as paid in its current state (${order.status}/${order.financialStatus})`,
          data: {
            from: order.financialStatus,
            to: "paid",
            reason:
              order.status !== "open"
                ? `Order is ${order.status}, not open`
                : `Order financial status is ${order.financialStatus}, not pending`,
          },
        });
      }

      const [updatedOrder] = await tx
        .update(orders)
        .set({
          financialStatus: "paid",
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id))
        .returning();

      await recordAuditLog({
        tx,
        context,
        action: "order.mark_paid",
        entityType: "order",
        entityId: updatedOrder.id,
        oldValues: { financialStatus: "pending" },
        newValues: { financialStatus: "paid" },
      });

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, updatedOrder.id))
        .orderBy(orderItems.createdAt);

      const refunds = await tx
        .select()
        .from(orderRefunds)
        .where(eq(orderRefunds.orderId, updatedOrder.id))
        .orderBy(orderRefunds.createdAt);

      return {
        id: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        customerId: updatedOrder.customerId,
        customerName: updatedOrder.customerName,
        customerPhone: updatedOrder.customerPhone,
        customerEmail: updatedOrder.customerEmail,
        status: updatedOrder.status,
        financialStatus: updatedOrder.financialStatus,
        fulfillmentStatus: updatedOrder.fulfillmentStatus,
        currency: updatedOrder.currency,
        subtotalPrice: updatedOrder.subtotalPrice,
        totalDiscounts: updatedOrder.totalDiscounts,
        totalTax: updatedOrder.totalTax,
        totalShipping: updatedOrder.totalShipping,
        shippingPrice: updatedOrder.totalShipping,
        totalPrice: updatedOrder.totalPrice,
        paymentMethod: updatedOrder.paymentMethod,
        discountCode: updatedOrder.discountCode,
        notes: updatedOrder.notes,
        shippingAddress: updatedOrder.shippingAddress,
        billingAddress: updatedOrder.billingAddress,
        cancelReason: updatedOrder.cancelReason,
        cancelledAt: updatedOrder.cancelledAt
          ? updatedOrder.cancelledAt.toISOString()
          : null,
        createdAt: updatedOrder.createdAt.toISOString(),
        updatedAt: updatedOrder.updatedAt.toISOString(),
        items: items.map((it) => ({
          id: it.id,
          orderId: it.orderId,
          variantId: it.variantId,
          productTitle: it.productTitle,
          variantTitle: it.variantTitle,
          sku: it.sku,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
          fulfilledQuantity: it.fulfilledQuantity,
          totalDiscount: it.totalDiscount,
          createdAt: it.createdAt.toISOString(),
        })),
        refunds: refunds.map((r) => ({
          id: r.id,
          orderId: r.orderId,
          staffId: r.staffId,
          amount: r.amount,
          reason: r.reason,
          restocked: r.restocked,
          createdAt: r.createdAt.toISOString(),
        })),
        fulfillments: [],
      };
    });
  });

/**
 * Fulfills order line items from a specific inventory location.
 * Side-effects: atomically decrements inventory levels, appends 'fulfillment' adjustments,
 * records shipment tracking, and re-evaluates order fulfillment_status.
 */
export const fulfillOrder = requireModule("orders")
  .input(FulfillOrderInputSchema)
  .output(FulfillmentOutputSchema)
  .handler(async ({ input, context }): Promise<FulfillmentOutput> => {
    try {
      return await db.transaction(async (tx) => {
        const matchingOrders = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, input.orderId))
          .for("update");
        const order = matchingOrders[0] as
          typeof orders.$inferSelect | undefined;

        if (!order) {
          throw new ORPCError("NOT_FOUND", {
            message: "Order not found",
          });
        }

        // Precondition: status == 'open' AND fulfillment_status != 'fulfilled'
        if (
          order.status !== "open" ||
          order.fulfillmentStatus === "fulfilled"
        ) {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: `Cannot fulfill order in current state (${order.status}/${order.fulfillmentStatus})`,
            data: {
              from: order.fulfillmentStatus,
              to: "fulfilled",
              reason:
                order.status !== "open"
                  ? `Order is ${order.status}, not open`
                  : "Order is already completely fulfilled",
            },
          });
        }

        // Verify location
        const location = await tx.query.locations.findFirst({
          where: (table) =>
            and(eq(table.id, input.locationId), eq(table.isActive, true)),
        });

        if (!location) {
          throw new ORPCError("NOT_FOUND", {
            message: "Fulfillment origin location not found or inactive",
          });
        }

        // Verify order items with row lock to serialize concurrent fulfills
        const orderItemIds = input.items.map((it) => it.orderItemId);
        const orderItemRows = await tx
          .select()
          .from(orderItems)
          .where(
            and(
              eq(orderItems.orderId, order.id),
              sql`${orderItems.id} IN ${orderItemIds}`,
            ),
          )
          .orderBy(orderItems.id)
          .for("update");

        const orderItemMap = new Map(orderItemRows.map((it) => [it.id, it]));

        for (const item of input.items) {
          const oi = orderItemMap.get(item.orderItemId);
          if (!oi) {
            throw new ORPCError("NOT_FOUND", {
              message: `Order item '${item.orderItemId}' not found in order`,
            });
          }

          const remainingUnfulfilled = oi.quantity - oi.fulfilledQuantity;
          if (item.quantity > remainingUnfulfilled) {
            throw new ORPCError("INVALID_STATE_TRANSITION", {
              status: 400,
              message: `Requested quantity (${item.quantity}) exceeds remaining unfulfilled quantity (${remainingUnfulfilled}) for item '${oi.productTitle}'`,
              data: {
                from: order.fulfillmentStatus,
                to: "partially_fulfilled",
                reason: `Requested quantity (${item.quantity}) exceeds unfulfilled quantity (${remainingUnfulfilled})`,
              },
            });
          }
        }

        // Ensure inventory_level rows exist before locking
        await tx
          .insert(inventoryLevels)
          .values(
            input.items.map((item) => {
              const oi = orderItemMap.get(item.orderItemId)!;
              return {
                variantId: oi.variantId,
                locationId: input.locationId,
                quantity: 0,
              };
            }),
          )
          .onConflictDoNothing();

        // Deadlock prevention: sort variantIds lexicographically and lock with SELECT ... FOR UPDATE
        const uniqueVariantIds = Array.from(
          new Set(
            input.items.map(
              (it) => orderItemMap.get(it.orderItemId)!.variantId,
            ),
          ),
        ).sort();

        const lockedLevels = await tx
          .select()
          .from(inventoryLevels)
          .where(
            and(
              eq(inventoryLevels.locationId, input.locationId),
              sql`${inventoryLevels.variantId} IN ${uniqueVariantIds}`,
            ),
          )
          .orderBy(inventoryLevels.locationId, inventoryLevels.variantId)
          .for("update");

        const levelMap = new Map(lockedLevels.map((l) => [l.variantId, l]));

        // Verify stock availability AFTER locking
        for (const item of input.items) {
          const oi = orderItemMap.get(item.orderItemId)!;
          const level = levelMap.get(oi.variantId);
          const available = level?.quantity ?? 0;
          if (available < item.quantity) {
            throw new ORPCError("INSUFFICIENT_STOCK", {
              status: 400,
              message: `Insufficient stock at location '${location.name}' for item '${oi.productTitle}'`,
              data: {
                locationId: input.locationId,
                available,
                requested: item.quantity,
              },
            });
          }
        }

        // Create order_fulfillments shipment
        const [fulfillment] = await tx
          .insert(orderFulfillments)
          .values({
            orderId: order.id,
            locationId: input.locationId,
            trackingCompany: input.trackingCompany,
            trackingNumber: input.trackingNumber,
            status: "success",
          })
          .returning();

        // Decrement inventory, log ledger adjustment, update item fulfilledQuantity
        for (const item of input.items) {
          const oi = orderItemMap.get(item.orderItemId)!;
          const level = levelMap.get(oi.variantId)!;
          const previousQty = level.quantity;
          const newQty = previousQty - item.quantity;
          level.quantity = newQty; // update local map in case multiple items share variant

          await tx
            .update(inventoryLevels)
            .set({
              quantity: newQty,
              updatedAt: new Date(),
            })
            .where(eq(inventoryLevels.id, level.id));

          await tx.insert(orderFulfillmentItems).values({
            fulfillmentId: fulfillment.id,
            orderItemId: oi.id,
            quantity: item.quantity,
          });

          await tx.insert(inventoryAdjustments).values({
            variantId: oi.variantId,
            locationId: input.locationId,
            staffId: context.staff.id,
            delta: -item.quantity,
            reason: "fulfillment",
            note: `Fulfillment #${fulfillment.id.slice(0, 8)} (${input.trackingCompany}: ${input.trackingNumber}) for order ${order.orderNumber}`,
            referenceId: fulfillment.id,
            previousQuantity: previousQty,
            newQuantity: newQty,
          });

          await tx
            .update(orderItems)
            .set({
              fulfilledQuantity: sql`${orderItems.fulfilledQuantity} + ${item.quantity}`,
            })
            .where(eq(orderItems.id, oi.id));
        }

        // Re-evaluate order fulfillment_status
        const allItems = await tx
          .select({
            totalQuantity:
              sql<number>`coalesce(sum(${orderItems.quantity}), 0)`.mapWith(
                Number,
              ),
            totalFulfilled:
              sql<number>`coalesce(sum(${orderItems.fulfilledQuantity}), 0)`.mapWith(
                Number,
              ),
          })
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id));

        const totalQty = allItems[0]?.totalQuantity ?? 0;
        const totalFulfilled = allItems[0]?.totalFulfilled ?? 0;

        const newFulfillmentStatus =
          totalFulfilled >= totalQty ? "fulfilled" : "partially_fulfilled";

        await tx
          .update(orders)
          .set({
            fulfillmentStatus: newFulfillmentStatus,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await recordAuditLog({
          tx,
          context,
          action: "order.fulfill",
          entityType: "order",
          entityId: order.id,
          oldValues: {
            fulfillmentStatus: order.fulfillmentStatus,
          },
          newValues: {
            fulfillmentStatus: newFulfillmentStatus,
            fulfillmentId: fulfillment.id,
            trackingCompany: input.trackingCompany,
            trackingNumber: input.trackingNumber,
          },
        });

        return {
          fulfillmentId: fulfillment.id,
          orderId: order.id,
          status: fulfillment.status,
          orderFulfillmentStatus: newFulfillmentStatus,
        };
      });
    } catch (error) {
      return handleOrderDbError(error);
    }
  });

/**
 * Cancels an order.
 * Preconditions:
 * 1. status == 'open'
 * 2. fulfillment_status == 'unfulfilled'
 * 3. if paid or partially_refunded, refundRemaining == true is mandatory to refund balance in the same transaction.
 */
export const cancelOrder = requireOrderManage
  .input(CancelOrderInputSchema)
  .output(CancelOrderOutputSchema)
  .handler(async ({ input, context }): Promise<CancelOrderOutput> => {
    try {
      return await db.transaction(async (tx) => {
        const matchingOrders = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, input.orderId))
          .for("update");
        const order = matchingOrders[0] as
          typeof orders.$inferSelect | undefined;

        if (!order) {
          throw new ORPCError("NOT_FOUND", {
            message: "Order not found",
          });
        }

        if (order.status !== "open") {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: `Cannot cancel order with status '${order.status}'`,
            data: {
              from: order.status,
              to: "cancelled",
              reason: "Only open orders can be cancelled",
            },
          });
        }

        if (order.fulfillmentStatus !== "unfulfilled") {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: `Cannot cancel order with fulfillment status '${order.fulfillmentStatus}'`,
            data: {
              from: order.fulfillmentStatus,
              to: "unfulfilled",
              reason:
                "Cannot cancel an order that has fulfilled or partially fulfilled items",
            },
          });
        }

        const isPaidOrPartiallyPaid =
          order.financialStatus === "paid" ||
          order.financialStatus === "partially_refunded";

        if (isPaidOrPartiallyPaid && !input.refundRemaining) {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message:
              "Unrefunded balance must be refunded upon cancellation (refundRemaining: true is required)",
            data: {
              from: order.financialStatus,
              to: "refunded",
              reason: "Unrefunded balance must be refunded upon cancellation",
            },
          });
        }

        let refundAmount: number | undefined;

        if (isPaidOrPartiallyPaid) {
          const [refundSum] = await tx
            .select({
              totalRefunded:
                sql<string>`coalesce(sum("order_refunds"."amount"), 0)`.mapWith(
                  String,
                ),
            })
            .from(orderRefunds)
            .where(eq(orderRefunds.orderId, order.id));

          const totalRefunded = parseFloat(refundSum.totalRefunded);
          const remainingBalance =
            Math.round((parseFloat(order.totalPrice) - totalRefunded) * 100) /
            100;

          if (remainingBalance > 0) {
            await tx.insert(orderRefunds).values({
              orderId: order.id,
              staffId: context.user.id,
              amount: remainingBalance.toFixed(2),
              reason:
                input.reason || "Automatic full refund upon order cancellation",
              restocked: false,
            });
            refundAmount = remainingBalance;
          }

          await tx
            .update(orders)
            .set({
              status: "cancelled",
              financialStatus: "refunded",
              cancelReason: input.reason || null,
              cancelledAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(orders.id, order.id));

          await recordAuditLog({
            tx,
            context,
            action: "order.cancel",
            entityType: "order",
            entityId: order.id,
            oldValues: {
              status: order.status,
              financialStatus: order.financialStatus,
            },
            newValues: {
              status: "cancelled",
              financialStatus: "refunded",
              cancelReason: input.reason || null,
              refundAmount,
            },
          });

          return {
            orderId: order.id,
            status: "cancelled" as const,
            financialStatus: "refunded" as const,
            refundAmount,
          };
        }

        await tx
          .update(orders)
          .set({
            status: "cancelled",
            cancelReason: input.reason || null,
            cancelledAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await recordAuditLog({
          tx,
          context,
          action: "order.cancel",
          entityType: "order",
          entityId: order.id,
          oldValues: {
            status: order.status,
            financialStatus: order.financialStatus,
          },
          newValues: {
            status: "cancelled",
            financialStatus: order.financialStatus,
            cancelReason: input.reason || null,
          },
        });

        return {
          orderId: order.id,
          status: "cancelled" as const,
          financialStatus: "pending" as const,
        };
      });
    } catch (error) {
      return handleOrderDbError(error);
    }
  });

/**
 * Issues a partial or full refund on an order.
 * Strictly verifies cumulative refund <= orders.total_price on the server.
 * Optional restockItems updates inventory level and logs ledger adjustment with reason = 'received'.
 */
export const refundOrder = requireOrderManage
  .input(RefundOrderInputSchema)
  .output(RefundOrderOutputSchema)
  .handler(async ({ input, context }): Promise<RefundOrderOutput> => {
    try {
      return await db.transaction(async (tx) => {
        const matchingOrders = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, input.orderId))
          .for("update");
        const order = matchingOrders[0] as
          typeof orders.$inferSelect | undefined;

        if (!order) {
          throw new ORPCError("NOT_FOUND", {
            message: "Order not found",
          });
        }

        if (order.status !== "open") {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: `Cannot refund order with status '${order.status}'`,
            data: {
              from: order.status,
              to: "open",
              reason: "Only open orders can be refunded",
            },
          });
        }

        if (
          order.financialStatus !== "paid" &&
          order.financialStatus !== "partially_refunded"
        ) {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: `Cannot refund order with financial status '${order.financialStatus}'`,
            data: {
              from: order.financialStatus,
              to: "partially_refunded",
              reason:
                order.financialStatus === "pending"
                  ? "Cannot refund an unpaid pending order"
                  : "Order is already fully refunded",
            },
          });
        }

        const [refundSum] = await tx
          .select({
            totalRefunded:
              sql<string>`coalesce(sum("order_refunds"."amount"), 0)`.mapWith(
                String,
              ),
          })
          .from(orderRefunds)
          .where(eq(orderRefunds.orderId, order.id));

        const totalRefunded = parseFloat(refundSum.totalRefunded);
        const orderTotal = parseFloat(order.totalPrice);
        const maxRefundable =
          Math.round((orderTotal - totalRefunded) * 100) / 100;

        if (maxRefundable <= 0) {
          throw new ORPCError("INVALID_STATE_TRANSITION", {
            status: 400,
            message: "Order is already fully refunded",
            data: {
              from: order.financialStatus,
              to: "refunded",
              reason: "No remaining refundable balance on order",
            },
          });
        }

        if (input.amount > maxRefundable) {
          throw new ORPCError("UNPROCESSABLE_CONTENT", {
            status: 422,
            message: `Requested refund amount (${input.amount.toFixed(2)}) exceeds remaining refundable balance (${maxRefundable.toFixed(2)})`,
            data: {
              maxRefundable,
              requested: input.amount,
            },
          });
        }

        const restocked = Boolean(
          input.restockItems && input.restockItems.length > 0,
        );

        if (restocked) {
          // Precondition: an order can only be restocked once
          const existingRestock = await tx
            .select({ id: orderRefunds.id })
            .from(orderRefunds)
            .where(
              and(
                eq(orderRefunds.orderId, order.id),
                eq(orderRefunds.restocked, true),
              ),
            )
            .limit(1);

          if (existingRestock.length > 0) {
            throw new ORPCError("UNPROCESSABLE_CONTENT", {
              status: 422,
              message:
                "Order items have already been restocked in a previous refund",
              data: {
                orderId: order.id,
                existingRefundId: existingRestock[0].id,
              },
            });
          }
        }

        const [refund] = await tx
          .insert(orderRefunds)
          .values({
            orderId: order.id,
            staffId: context.user.id,
            amount: input.amount.toFixed(2),
            reason: input.reason || null,
            restocked,
          })
          .returning();

        if (input.restockItems && input.restockItems.length > 0) {
          const restockItemIds = input.restockItems.map((r) => r.orderItemId);
          const orderItemRows = await tx
            .select()
            .from(orderItems)
            .where(
              and(
                eq(orderItems.orderId, order.id),
                sql`${orderItems.id} IN ${restockItemIds}`,
              ),
            );

          const orderItemMap = new Map(orderItemRows.map((it) => [it.id, it]));

          // Precondition: each restocked quantity <= fulfilledQuantity of that item
          const requestedQtyByItem = new Map<string, number>();
          for (const restock of input.restockItems) {
            requestedQtyByItem.set(
              restock.orderItemId,
              (requestedQtyByItem.get(restock.orderItemId) ?? 0) +
                restock.quantity,
            );
          }

          for (const [orderItemId, requestedQty] of requestedQtyByItem) {
            const oi = orderItemMap.get(orderItemId);
            if (!oi) {
              throw new ORPCError("NOT_FOUND", {
                message: `Order item '${orderItemId}' not found in order`,
              });
            }

            if (requestedQty > oi.fulfilledQuantity) {
              throw new ORPCError("UNPROCESSABLE_CONTENT", {
                status: 422,
                message: `Restock quantity (${requestedQty}) exceeds fulfilled quantity (${oi.fulfilledQuantity}) for item '${oi.productTitle}'`,
                data: {
                  orderItemId: oi.id,
                  fulfilledQuantity: oi.fulfilledQuantity,
                  requestedQuantity: requestedQty,
                },
              });
            }
          }

          for (const restock of input.restockItems) {
            const oi = orderItemMap.get(restock.orderItemId);
            if (!oi) {
              throw new ORPCError("NOT_FOUND", {
                message: `Order item '${restock.orderItemId}' not found in order`,
              });
            }

            const location = await tx.query.locations.findFirst({
              where: (table) =>
                and(eq(table.id, restock.locationId), eq(table.isActive, true)),
            });

            if (!location) {
              throw new ORPCError("NOT_FOUND", {
                message: `Restock location '${restock.locationId}' not found or inactive`,
              });
            }

            await tx
              .insert(inventoryLevels)
              .values({
                variantId: oi.variantId,
                locationId: restock.locationId,
                quantity: 0,
              })
              .onConflictDoNothing();
          }

          // Deadlock prevention: sort restock items by locationId then variantId and lock rows
          const restockKeys = Array.from(
            new Set(
              input.restockItems.map((r) => {
                const oi = orderItemMap.get(r.orderItemId)!;
                return `${r.locationId}:${oi.variantId}`;
              }),
            ),
          ).sort();

          const levelMap = new Map<
            string,
            typeof inventoryLevels.$inferSelect
          >();

          for (const key of restockKeys) {
            const [locId, varId] = key.split(":");
            const levels = await tx
              .select()
              .from(inventoryLevels)
              .where(
                and(
                  eq(inventoryLevels.locationId, locId),
                  eq(inventoryLevels.variantId, varId),
                ),
              )
              .for("update");
            if (levels[0]) {
              levelMap.set(key, levels[0]);
            }
          }

          for (const restock of input.restockItems) {
            const oi = orderItemMap.get(restock.orderItemId)!;
            const key = `${restock.locationId}:${oi.variantId}`;
            const currentLevel = levelMap.get(key)!;
            const previousQty = currentLevel.quantity;
            const newQty = previousQty + restock.quantity;
            currentLevel.quantity = newQty;

            await tx
              .update(inventoryLevels)
              .set({
                quantity: newQty,
                updatedAt: new Date(),
              })
              .where(eq(inventoryLevels.id, currentLevel.id));

            await tx.insert(inventoryAdjustments).values({
              variantId: oi.variantId,
              locationId: restock.locationId,
              staffId: context.staff.id,
              delta: restock.quantity,
              reason: "received",
              referenceId: refund.id,
              note: `Restocked from refund #${refund.id.slice(0, 8)} for order ${order.orderNumber}`,
              previousQuantity: previousQty,
              newQuantity: newQty,
            });
          }
        }

        const newTotalRefunded =
          Math.round((totalRefunded + input.amount) * 100) / 100;
        const newFinancialStatus =
          newTotalRefunded >= orderTotal ? "refunded" : "partially_refunded";

        await tx
          .update(orders)
          .set({
            financialStatus: newFinancialStatus,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));

        await recordAuditLog({
          tx,
          context,
          action: "order.refund",
          entityType: "order",
          entityId: order.id,
          oldValues: {
            financialStatus: order.financialStatus,
          },
          newValues: {
            financialStatus: newFinancialStatus,
            refundAmount: input.amount,
            refundId: refund.id,
            reason: input.reason || null,
            restocked,
          },
        });

        return {
          refundId: refund.id,
          orderId: order.id,
          amount: input.amount,
          financialStatus: newFinancialStatus,
          restocked,
        };
      });
    } catch (error) {
      return handleOrderDbError(error);
    }
  });

/**
 * Archives an order.
 * Preconditions: order must be open, fulfilled, and financially settled ('paid' or 'refunded').
 */
export const archiveOrder = requireOrderManage
  .input(ArchiveOrderInputSchema)
  .output(ArchiveOrderOutputSchema)
  .handler(async ({ input, context }): Promise<ArchiveOrderOutput> => {
    return await runMutationTx(async (tx) => {
      const order = await tx.query.orders.findFirst({
        where: (table) => eq(table.id, input.orderId),
      });

      if (!order) {
        throw new ORPCError("NOT_FOUND", {
          message: "Order not found",
        });
      }

      const isFinanciallySettled =
        order.financialStatus === "paid" ||
        order.financialStatus === "refunded";

      if (
        order.status !== "open" ||
        order.fulfillmentStatus !== "fulfilled" ||
        !isFinanciallySettled
      ) {
        throw new ORPCError("INVALID_STATE_TRANSITION", {
          status: 400,
          message: `Cannot archive order: order must be open, fulfilled, and financially settled. Current: ${order.status}/${order.fulfillmentStatus}/${order.financialStatus}`,
          data: {
            from: order.status,
            to: "archived",
            reason:
              order.status !== "open"
                ? `Order is ${order.status}, not open`
                : order.fulfillmentStatus !== "fulfilled"
                  ? `Order fulfillment status is ${order.fulfillmentStatus}, not fulfilled`
                  : `Order financial status is ${order.financialStatus}, not settled (paid or refunded)`,
          },
        });
      }

      await tx
        .update(orders)
        .set({
          status: "archived",
          updatedAt: new Date(),
        })
        .where(eq(orders.id, order.id));

      await recordAuditLog({
        tx,
        context,
        action: "order.archive",
        entityType: "order",
        entityId: order.id,
        oldValues: { status: "open" },
        newValues: { status: "archived" },
      });

      return {
        orderId: order.id,
        status: "archived" as const,
      };
    });
  });

export const ordersRouter = {
  list: listOrders,
  get: getOrder,
  create: createOrder,
  markPaid: markOrderPaid,
  fulfill: fulfillOrder,
  cancel: cancelOrder,
  refund: refundOrder,
  archive: archiveOrder,
};
