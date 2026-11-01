import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OrderDetail } from "@/orpc/schema/order";

import { CancelDialog } from "../components/cancel-dialog";

const t = (key: string): string => key;

const order = (overrides: Partial<OrderDetail> = {}): OrderDetail => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  customerId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  customerName: "Nguyễn Văn An",
  customerPhone: null,
  customerEmail: null,
  status: "open",
  financialStatus: "paid",
  fulfillmentStatus: "unfulfilled",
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
  items: [],
  refunds: [],
  fulfillments: [],
  ...overrides,
});

const setup = (
  overrides: Partial<OrderDetail> = {},
  error: string | null = null,
) => {
  const onConfirm = vi.fn();

  render(
    <CancelDialog
      order={order(overrides)}
      open
      locale="vi"
      t={t}
      error={error}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  );

  return { onConfirm };
};

describe("CancelDialog", () => {
  it("states that a paid order refunds the remainder, and cannot opt out", async () => {
    const { onConfirm } = setup();

    expect(screen.getByText("orders.cancel.refund_required")).toBeVisible();

    await userEvent.click(screen.getByTestId("cancel-next"));
    expect(screen.getByTestId("cancel-summary-refund")).toHaveTextContent(
      "450.000 ₫",
    );

    await userEvent.click(screen.getByTestId("cancel-confirm"));
    // No checkbox exists: the flag is derived from the payment state.
    expect(onConfirm).toHaveBeenCalledWith({
      reason: "customer_request",
      refundRemaining: true,
    });
  });

  it("does not claim a refund on an unpaid order", async () => {
    const { onConfirm } = setup({ financialStatus: "pending" });

    expect(
      screen.queryByText("orders.cancel.refund_required"),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId("cancel-next"));
    expect(screen.getByTestId("cancel-summary-refund")).toHaveTextContent("—");

    await userEvent.click(screen.getByTestId("cancel-confirm"));
    expect(onConfirm).toHaveBeenCalledWith({
      reason: "customer_request",
      refundRemaining: false,
    });
  });

  it("shows the impact before writing anything", async () => {
    const { onConfirm } = setup();

    await userEvent.click(screen.getByTestId("cancel-next"));

    expect(screen.getByTestId("cancel-summary-status")).toHaveTextContent(
      "orders.status.cancelled",
    );
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("carries the chosen reason through to the procedure", async () => {
    const { onConfirm } = setup();

    await userEvent.click(screen.getByTestId("cancel-reason"));
    await userEvent.click(
      await screen.findByRole("option", { name: "orders.cancel.reason_fraud" }),
    );
    await userEvent.click(screen.getByTestId("cancel-next"));
    await userEvent.click(screen.getByTestId("cancel-confirm"));

    expect(onConfirm).toHaveBeenCalledWith({
      reason: "fraud",
      refundRemaining: true,
    });
  });

  it("shows the server's refusal instead of closing", () => {
    setup({}, "orders.cancel.error_state");

    expect(screen.getByTestId("cancel-server-error")).toHaveTextContent(
      "orders.cancel.error_state",
    );
  });
});
