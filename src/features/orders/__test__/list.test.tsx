import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OrderListItem } from "@/orpc/schema/order";

import { OrderList } from "../list";

const t = (key: string): string => key;

const item = (overrides: Partial<OrderListItem> = {}): OrderListItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  createdAt: "2026-11-01T07:30:00.000Z",
  status: "open",
  financialStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  customerName: "Nguyễn Văn An",
  customerPhone: "0901234567",
  customerEmail: "an@example.com",
  itemCount: 3,
  totalPrice: "420000.00",
  ...overrides,
});

describe("OrderList", () => {
  it("renders the order number, snapshot customer, three badges and the totals", () => {
    render(<OrderList items={[item()]} locale="vi" t={t} />);

    expect(screen.getAllByTestId("order-row")).toHaveLength(1);
    expect(screen.getByTestId("order-number")).toHaveTextContent("#1001");
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.getByText("0901234567")).toBeInTheDocument();

    // The three axes stay separate: a paid but unshipped order must show both.
    expect(screen.getByTestId("order-status")).toHaveTextContent(
      "orders.status.open",
    );
    expect(screen.getByTestId("order-financial")).toHaveTextContent(
      "orders.financial.paid",
    );
    expect(screen.getByTestId("order-fulfillment")).toHaveTextContent(
      "orders.fulfillment.unfulfilled",
    );

    expect(screen.getByText("3 orders.items_unit")).toBeInTheDocument();
    expect(screen.getByText("420.000 ₫")).toBeInTheDocument();
  });

  it("falls back to the email, then a dash, when there is no phone", () => {
    const { rerender } = render(
      <OrderList items={[item({ customerPhone: null })]} locale="vi" t={t} />,
    );

    expect(screen.getByText("an@example.com")).toBeInTheDocument();

    rerender(
      <OrderList
        items={[item({ customerPhone: null, customerEmail: null })]}
        locale="vi"
        t={t}
      />,
    );

    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("opens the row menu and reports the order to view", async () => {
    const onView = vi.fn();
    const row = item();

    render(<OrderList items={[row]} locale="vi" t={t} onView={onView} />);

    await userEvent.click(screen.getByLabelText("orders.actions_for"));
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("orders.action_view"));

    expect(onView).toHaveBeenCalledWith(row);
  });

  it("offers to clear filters only when a filter produced no rows", () => {
    const onClearFilters = vi.fn();

    render(
      <OrderList
        items={[]}
        locale="vi"
        hasFilters
        t={t}
        onClearFilters={onClearFilters}
      />,
    );

    screen.getByText("orders.clear_filters").click();
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("shows the setup empty state and skeletons", () => {
    const { rerender } = render(<OrderList items={[]} locale="vi" t={t} />);

    expect(screen.getByText("orders.empty_title")).toBeInTheDocument();

    rerender(<OrderList items={[]} locale="vi" loading t={t} />);

    expect(screen.getByTestId("orders-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("orders-empty")).not.toBeInTheDocument();
  });
});
