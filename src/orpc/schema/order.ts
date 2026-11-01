import { z } from "zod";

export const OrderStatusSchema = z.enum(["open", "archived", "cancelled"]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const OrderFinancialStatusSchema = z.enum([
  "pending",
  "paid",
  "partially_refunded",
  "refunded",
]);
export type OrderFinancialStatus = z.infer<typeof OrderFinancialStatusSchema>;

export const OrderFulfillmentStatusSchema = z.enum([
  "unfulfilled",
  "partially_fulfilled",
  "fulfilled",
]);
export type OrderFulfillmentStatus = z.infer<
  typeof OrderFulfillmentStatusSchema
>;

export const OrderPaymentMethodSchema = z.enum([
  "cod",
  "bank_transfer",
  "vnpay",
]);
export type OrderPaymentMethod = z.infer<typeof OrderPaymentMethodSchema>;

export const OrderListItemSchema = z.object({
  id: z.string().uuid(),
  orderNumber: z.string(),
  createdAt: z.string(),
  status: OrderStatusSchema,
  financialStatus: OrderFinancialStatusSchema,
  fulfillmentStatus: OrderFulfillmentStatusSchema,
  customerName: z.string(),
  customerPhone: z.string().nullable(),
  customerEmail: z.string().nullable(),
  itemCount: z.number().int(),
  totalPrice: z.string(),
});
export type OrderListItem = z.infer<typeof OrderListItemSchema>;

export const ListOrdersInputSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
  status: OrderStatusSchema.optional(),
  financialStatus: OrderFinancialStatusSchema.optional(),
  fulfillmentStatus: OrderFulfillmentStatusSchema.optional(),
  q: z.string().optional(),
  dateRange: z
    .object({
      from: z.string().optional(),
      to: z.string().optional(),
    })
    .optional(),
});
export type ListOrdersInput = z.infer<typeof ListOrdersInputSchema>;

export const ListOrdersOutputSchema = z.object({
  items: z.array(OrderListItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  totalPages: z.number().int(),
});
export type ListOrdersOutput = z.infer<typeof ListOrdersOutputSchema>;

export const GetOrderInputSchema = z.object({
  id: z.string().uuid(),
});
export type GetOrderInput = z.infer<typeof GetOrderInputSchema>;

export const OrderItemDetailSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  variantId: z.string().uuid(),
  productTitle: z.string(),
  variantTitle: z.string().nullable(),
  sku: z.string(),
  unitPrice: z.string(),
  quantity: z.number().int(),
  fulfilledQuantity: z.number().int(),
  totalDiscount: z.string(),
  createdAt: z.string(),
});
export type OrderItemDetail = z.infer<typeof OrderItemDetailSchema>;

export const OrderRefundDetailSchema = z.object({
  id: z.string().uuid(),
  orderId: z.string().uuid(),
  staffId: z.string().uuid().nullable(),
  amount: z.string(),
  reason: z.string().nullable(),
  restocked: z.boolean(),
  createdAt: z.string(),
});
export type OrderRefundDetail = z.infer<typeof OrderRefundDetailSchema>;

export const OrderDetailSchema = z.object({
  id: z.string().uuid(),
  orderNumber: z.string(),
  customerId: z.string().uuid(),
  customerName: z.string(),
  customerPhone: z.string().nullable(),
  customerEmail: z.string().nullable(),
  status: OrderStatusSchema,
  financialStatus: OrderFinancialStatusSchema,
  fulfillmentStatus: OrderFulfillmentStatusSchema,
  currency: z.string(),
  subtotalPrice: z.string(),
  totalDiscounts: z.string(),
  totalTax: z.string(),
  totalShipping: z.string(),
  shippingPrice: z.string().optional(),
  totalPrice: z.string(),
  paymentMethod: OrderPaymentMethodSchema,
  discountCode: z.string().nullable(),
  notes: z.string().nullable(),
  shippingAddress: z.string(),
  billingAddress: z.string().nullable(),
  cancelReason: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  items: z.array(OrderItemDetailSchema),
  refunds: z.array(OrderRefundDetailSchema),
});
export type OrderDetail = z.infer<typeof OrderDetailSchema>;

export const CreateOrderItemInputSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1),
  unitPrice: z.number().min(0).optional(),
});
export type CreateOrderItemInput = z.infer<typeof CreateOrderItemInputSchema>;

export const CreateOrderInputSchema = z.object({
  customerId: z.string().uuid(),
  customerName: z.string().min(1).optional(),
  customerPhone: z.string().optional().nullable(),
  customerEmail: z.string().email().optional().nullable(),
  currency: z.string().length(3).default("VND"),
  paymentMethod: OrderPaymentMethodSchema,
  notes: z.string().optional().nullable(),
  discountCode: z.string().optional().nullable(),
  shippingAddress: z.string().min(1).optional(),
  billingAddress: z.string().optional().nullable(),
  items: z
    .array(CreateOrderItemInputSchema)
    .min(1, "Order must contain at least one item"),
  shippingFee: z.number().min(0).default(0),
  taxFee: z.number().min(0).default(0),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;

export const MarkOrderPaidInputSchema = z.object({
  orderId: z.string().uuid(),
});
export type MarkOrderPaidInput = z.infer<typeof MarkOrderPaidInputSchema>;
