import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OrderDetail } from "@/orpc/schema/order";

import { OrderDetailPage } from "../detail";

const t = (key: string): string => key;

const order = (overrides: Partial<OrderDetail> = {}): OrderDetail => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  customerId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  customerName: "Nguyễn Văn An",
  customerPhone: "0901234567",
  customerEmail: "an@example.com",
  status: "open",
  financialStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "VND",
  subtotalPrice: "420000.00",
  totalDiscounts: "20000.00",
  totalTax: "0.00",
  totalShipping: "30000.00",
  totalPrice: "430000.00",
  paymentMethod: "cod",
  discountCode: null,
  notes: null,
  shippingAddress: "12 Lê Lợi, HCM",
  billingAddress: null,
  cancelReason: null,
  cancelledAt: null,
  createdAt: "2026-11-01T07:30:00.000Z",
  updatedAt: "2026-11-01T07:30:00.000Z",
  items: [
    {
      id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "3e4f5a6b-7c80-4382-8596-d7e8f9a0b1c2",
      productTitle: "Áo thun Cotton",
      variantTitle: "S",
      sku: "AT-001-S",
      unitPrice: "140000.00",
      quantity: 3,
      fulfilledQuantity: 0,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
  ],
  refunds: [],
  fulfillments: [],
  ...overrides,
});

const renderDetail = (overrides: Partial<OrderDetail> = {}) =>
  render(
    <OrderDetailPage
      order={order(overrides)}
      locale="vi"
      t={t}
      onBack={vi.fn()}
    />,
  );

describe("OrderDetailPage", () => {
  it("shows the three statuses as three separate badges", () => {
    renderDetail();

    expect(screen.getByTestId("order-detail-status")).toHaveTextContent(
      "orders.status.open",
    );
    expect(screen.getByTestId("order-detail-financial")).toHaveTextContent(
      "orders.financial.paid",
    );
    expect(screen.getByTestId("order-detail-fulfillment")).toHaveTextContent(
      "orders.fulfillment.unfulfilled",
    );
  });

  it("renders the item snapshot and its line total", () => {
    renderDetail();

    expect(screen.getByText("Áo thun Cotton")).toBeInTheDocument();
    expect(screen.getByText("AT-001-S")).toBeInTheDocument();
    // 140.000 × 3 — scoped to the items table, because the subtotal row shows
    // the same figure.
    expect(
      within(screen.getByTestId("order-items")).getByText("420.000 ₫"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("order-total")).toHaveTextContent("430.000 ₫");
  });

  it("shows the shipping snapshot and, when present, the refunds", () => {
    const { rerender } = renderDetail();

    expect(screen.getByTestId("order-shipping-address")).toHaveTextContent(
      "12 Lê Lợi, HCM",
    );

    rerender(
      <OrderDetailPage
        order={order({
          financialStatus: "partially_refunded",
          refunds: [
            {
              id: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
              orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
              staffId: null,
              amount: "30000.00",
              reason: "Hàng lỗi",
              restocked: true,
              createdAt: "2026-11-02T07:30:00.000Z",
            },
          ],
        })}
        locale="vi"
        t={t}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByTestId("order-refund-row")).toBeInTheDocument();
    // 430.000 − 30.000
    expect(screen.getByTestId("order-refundable")).toHaveTextContent(
      "400.000 ₫",
    );
  });

  it("goes back to the list from the header", async () => {
    const onBack = vi.fn();

    render(
      <OrderDetailPage order={order()} locale="vi" t={t} onBack={onBack} />,
    );

    await userEvent.click(screen.getByLabelText("orders.back_to_list"));

    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
