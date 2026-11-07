import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OrderDetail } from "@/orpc/schema/order";

import { ArchiveDialog } from "../components/archive-dialog";

const t = (key: string): string => key;

const order: OrderDetail = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  customerId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  customerName: "Nguyễn Văn An",
  customerPhone: null,
  customerEmail: null,
  status: "open",
  financialStatus: "paid",
  fulfillmentStatus: "fulfilled",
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
};

const setup = (error: string | null = null) => {
  const onConfirm = vi.fn();

  render(
    <ArchiveDialog
      order={order}
      open
      t={t}
      error={error}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  );

  return { onConfirm };
};

describe("ArchiveDialog", () => {
  it("says nothing moves in stock or money", () => {
    setup();

    expect(screen.getByText("orders.archive.no_side_effects")).toBeVisible();
    expect(screen.getByTestId("archive-summary-status")).toHaveTextContent(
      "orders.status.archived",
    );
  });

  it("needs the second step before it writes", async () => {
    const { onConfirm } = setup();

    await userEvent.click(screen.getByTestId("archive-next"));
    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("archive-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("shows the server's refusal inside the dialog", () => {
    setup("orders.archive.error_state");

    expect(screen.getByTestId("archive-server-error")).toHaveTextContent(
      "orders.archive.error_state",
    );
  });
});
