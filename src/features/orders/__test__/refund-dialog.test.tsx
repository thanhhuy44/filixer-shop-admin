import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Location } from "@/orpc/schema/inventory";
import type { OrderDetail } from "@/orpc/schema/order";

import { RefundDialog } from "../components/refund-dialog";

const t = (key: string): string => key;

const LOCATION_ID = "53fc427c-1d2e-4b3a-8c4d-9e0f1a2b3c4d";
const LINE_A = "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1";
const LINE_B = "3e4f5a6b-7c80-4382-8596-d7e8f9a0b1c2";

const LOCATIONS: readonly Location[] = [
  {
    id: LOCATION_ID,
    name: "Kho HCM",
    addressLine1: null,
    addressLine2: null,
    city: null,
    country: "VN",
    isActive: true,
    isFulfillmentOrigin: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
  },
];

const order = (overrides: Partial<OrderDetail> = {}): OrderDetail => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  customerId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  customerName: "Nguyễn Văn An",
  customerPhone: null,
  customerEmail: null,
  status: "open",
  financialStatus: "partially_refunded",
  fulfillmentStatus: "partially_fulfilled",
  currency: "VND",
  subtotalPrice: "420000.00",
  totalDiscounts: "0.00",
  totalTax: "0.00",
  totalShipping: "30000.00",
  totalPrice: "450000.00",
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
      id: LINE_A,
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
      productTitle: "Áo thun Cotton",
      variantTitle: "S",
      sku: "AT-001-S",
      unitPrice: "140000.00",
      quantity: 3,
      fulfilledQuantity: 2,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
    {
      id: LINE_B,
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "5a6b7c8d-9e01-44a4-9b18-f9a0b1c2d3e4",
      productTitle: "Ly sứ",
      variantTitle: null,
      sku: "LY-002",
      unitPrice: "50000.00",
      quantity: 2,
      // Never shipped: it cannot be restocked.
      fulfilledQuantity: 0,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
  ],
  refunds: [
    {
      id: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      staffId: null,
      amount: "50000.00",
      reason: "damaged",
      restocked: false,
      createdAt: "2026-11-02T07:30:00.000Z",
    },
  ],
  fulfillments: [],
  ...overrides,
});

const setup = (overrides: Partial<OrderDetail> = {}) => {
  const onConfirm = vi.fn();

  render(
    <RefundDialog
      order={order(overrides)}
      locations={LOCATIONS}
      open
      locale="vi"
      t={t}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  );

  return { onConfirm };
};

describe("RefundDialog", () => {
  it("shows the ceiling the server's own totals produce", () => {
    setup();

    // 450.000 total, 50.000 already refunded → 400.000 still refundable.
    expect(screen.getByTestId("refund-remaining")).toHaveTextContent(
      "400.000 ₫",
    );
  });

  it("refuses an amount above the remaining balance", async () => {
    setup();

    await userEvent.type(screen.getByTestId("refund-amount"), "400001");

    expect(screen.getByTestId("refund-draft-error")).toHaveTextContent(
      "orders.refund.error_over_remaining",
    );
    expect(screen.getByTestId("refund-next")).toBeDisabled();
  });

  it("fills the maximum, which the procedure accepts", async () => {
    setup();

    await userEvent.click(screen.getByTestId("refund-max"));
    expect(screen.getByTestId("refund-amount")).toHaveValue(400000);

    await userEvent.click(screen.getByTestId("refund-next"));
    expect(screen.getByTestId("refund-summary-status")).toHaveTextContent(
      "orders.financial.refunded",
    );
  });

  it("only offers to restock what actually shipped", async () => {
    setup();

    await userEvent.click(screen.getByTestId("refund-restock"));

    expect(screen.getByText("Áo thun Cotton")).toBeVisible();
    expect(screen.queryByText("Ly sứ")).not.toBeInTheDocument();
  });

  it("requires a warehouse before it restocks anything", async () => {
    setup();

    await userEvent.type(screen.getByTestId("refund-amount"), "100000");
    await userEvent.click(screen.getByTestId("refund-restock"));
    await userEvent.type(screen.getByTestId("refund-restock-qty"), "1");

    expect(screen.getByTestId("refund-draft-error")).toHaveTextContent(
      "orders.refund.error_restock_location_required",
    );
  });

  it("sends the amount as a number and the restock array with the warehouse", async () => {
    const { onConfirm } = setup();

    await userEvent.type(screen.getByTestId("refund-amount"), "100000");
    await userEvent.click(screen.getByTestId("refund-restock"));
    await userEvent.click(screen.getByTestId("refund-restock-location"));
    await userEvent.click(
      await screen.findByRole("option", { name: "Kho HCM" }),
    );
    await userEvent.type(screen.getByTestId("refund-restock-qty"), "2");
    await userEvent.click(screen.getByTestId("refund-next"));
    await userEvent.click(screen.getByTestId("refund-confirm"));

    expect(onConfirm).toHaveBeenCalledWith({
      amount: "100000",
      reason: "customer_request",
      restock: true,
      restockLocationId: LOCATION_ID,
      restockQuantities: { [LINE_A]: 2 },
    });
  });

  it("sends no restock array when the toggle is off", async () => {
    const { onConfirm } = setup();

    await userEvent.type(screen.getByTestId("refund-amount"), "100000");
    await userEvent.click(screen.getByTestId("refund-next"));
    await userEvent.click(screen.getByTestId("refund-confirm"));

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ restock: false, restockQuantities: {} }),
    );
  });
});
