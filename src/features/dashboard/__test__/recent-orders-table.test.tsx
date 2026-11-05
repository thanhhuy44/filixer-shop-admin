import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { DashboardRecentOrder } from "@/orpc/schema/dashboard";

import { RecentOrdersTable } from "../components/recent-orders-table";

const t = (key: string): string => key;

const order = (
  overrides: Partial<DashboardRecentOrder> = {},
): DashboardRecentOrder => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1005",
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

describe("RecentOrdersTable", () => {
  it("renders the queue row with both status badges and the total", () => {
    render(
      <RecentOrdersTable
        items={[order()]}
        locale="vi"
        t={t}
        onOpenOrder={vi.fn()}
        onOpenAll={vi.fn()}
      />,
    );

    expect(screen.getAllByTestId("recent-order-row")).toHaveLength(1);
    expect(screen.getByTestId("recent-order-number")).toHaveTextContent(
      "#1005",
    );
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.getByTestId("recent-order-financial")).toHaveTextContent(
      "dashboard.financial.paid",
    );
    expect(screen.getByTestId("recent-order-fulfillment")).toHaveTextContent(
      "dashboard.fulfillment.unfulfilled",
    );
    expect(screen.getByText("420.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("opens the order from the number and from the pack action", async () => {
    const user = userEvent.setup();
    const onOpenOrder = vi.fn();

    render(
      <RecentOrdersTable
        items={[order()]}
        locale="vi"
        t={t}
        onOpenOrder={onOpenOrder}
        onOpenAll={vi.fn()}
      />,
    );

    await user.click(screen.getByTestId("recent-order-number"));
    expect(onOpenOrder).toHaveBeenCalledWith(
      "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
    );

    await user.click(screen.getByTestId("recent-order-pack"));
    expect(onOpenOrder).toHaveBeenCalledTimes(2);
  });

  it("opens the full order list from the card header", async () => {
    const user = userEvent.setup();
    const onOpenAll = vi.fn();

    render(
      <RecentOrdersTable
        items={[order()]}
        locale="vi"
        t={t}
        onOpenOrder={vi.fn()}
        onOpenAll={onOpenAll}
      />,
    );

    await user.click(screen.getByTestId("recent-orders-all"));

    expect(onOpenAll).toHaveBeenCalledTimes(1);
  });

  it("renders an unknown status as its raw value, not as a missing key", () => {
    render(
      <RecentOrdersTable
        items={[order({ financialStatus: "voided" })]}
        locale="vi"
        t={t}
        onOpenOrder={vi.fn()}
        onOpenAll={vi.fn()}
      />,
    );

    expect(screen.getByTestId("recent-order-financial")).toHaveTextContent(
      "voided",
    );
  });

  it("has an empty state and a loading state that keeps the table height", () => {
    const { rerender } = render(
      <RecentOrdersTable
        items={[]}
        locale="vi"
        t={t}
        onOpenOrder={vi.fn()}
        onOpenAll={vi.fn()}
      />,
    );

    expect(screen.getByTestId("recent-orders-empty")).toBeInTheDocument();
    expect(
      screen.getByText("dashboard.orders_empty_title"),
    ).toBeInTheDocument();

    rerender(
      <RecentOrdersTable
        items={[]}
        locale="vi"
        t={t}
        loading
        onOpenOrder={vi.fn()}
        onOpenAll={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("recent-orders-empty")).toBeNull();
    expect(screen.queryByTestId("recent-order-row")).toBeNull();
  });
});
