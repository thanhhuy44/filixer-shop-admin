import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";

import { db } from "@/db/index.ts";
import {
  customerAddresses,
  customers,
  orderItems,
  orderRefunds,
  orders,
  products,
  productVariants,
} from "@/db/schema.ts";
import { handleOrderDbError } from "@/orpc/db-error.ts";
import { requireModule, requireOrderManage } from "@/orpc/procedure.ts";
import {
  CreateOrderInputSchema,
  GetOrderInputSchema,
  ListOrdersInputSchema,
  ListOrdersOutputSchema,
  MarkOrderPaidInputSchema,
  OrderDetailSchema,
} from "@/orpc/schema/order.ts";
import type { ListOrdersOutput, OrderDetail } from "@/orpc/schema/order.ts";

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
          ilike(orders.orderNumber, pattern),
          ilike(orders.customerName, pattern),
          ilike(orders.customerEmail, pattern),
          ilike(orders.customerPhone, pattern),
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
      .orderBy(desc(orders.createdAt))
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
    };
  });

/**
 * Creates an order, capturing immutable customer and product snapshots,
 * calculating financials, and inserting line items atomically in a transaction.
 */
export const createOrder = requireOrderManage
  .input(CreateOrderInputSchema)
  .output(OrderDetailSchema)
  .handler(async ({ input }): Promise<OrderDetail> => {
    if (input.discountCode && input.discountCode.trim()) {
      throw new ORPCError("VALIDATION_FAILED", {
        message: "Discount code is not supported in draft order creation",
        data: { field: "discountCode" },
      });
    }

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

        // 3. Resolve shipping address
        let shippingAddress = input.shippingAddress?.trim();
        if (!shippingAddress) {
          const defaultAddresses = await tx
            .select()
            .from(customerAddresses)
            .where(
              and(
                eq(customerAddresses.customerId, cust.id),
                eq(customerAddresses.isDefault, true),
              ),
            )
            .limit(1);

          if (defaultAddresses.length > 0) {
            const defaultAddr = defaultAddresses[0];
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
        }

        if (!shippingAddress) {
          throw new ORPCError("VALIDATION_FAILED", {
            message: "Shipping address is required to create an order",
          });
        }

        // 4. Verify product variants & snapshot product info
        const variantIds = input.items.map((it) => it.variantId);
        const variantRows = await tx
          .select({
            id: productVariants.id,
            sku: productVariants.sku,
            price: productVariants.price,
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
        const itemInserts = input.items.map((item) => {
          const v = variantMap.get(item.variantId)!;
          const unitPrice = Math.round(parseFloat(v.price) * 100) / 100;
          const lineTotal = Math.round(unitPrice * item.quantity * 100) / 100;
          subtotal = Math.round((subtotal + lineTotal) * 100) / 100;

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

        const totalDiscounts = 0;
        const totalTax = Math.round(input.taxFee * 100) / 100;
        const totalShipping = Math.round(input.shippingFee * 100) / 100;
        const totalPrice = Math.max(
          0,
          Math.round(
            (subtotal - totalDiscounts + totalShipping + totalTax) * 100,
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
            discountCode: input.discountCode || null,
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
  .handler(async ({ input }): Promise<OrderDetail> => {
    const order = await db.query.orders.findFirst({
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

    const [updatedOrder] = await db
      .update(orders)
      .set({
        financialStatus: "paid",
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    const items = await db
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, updatedOrder.id))
      .orderBy(orderItems.createdAt);

    const refunds = await db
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
    };
  });

export const ordersRouter = {
  list: listOrders,
  get: getOrder,
  create: createOrder,
  markPaid: markOrderPaid,
};
