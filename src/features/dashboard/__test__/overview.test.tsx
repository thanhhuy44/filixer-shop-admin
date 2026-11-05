import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { DashboardSummaryOutput } from "@/orpc/schema/dashboard";

import { DashboardOverview } from "../overview";

const t = (key: string): string => key;

const summary = (
  overrides: Partial<DashboardSummaryOutput> = {},
): DashboardSummaryOutput => ({
  grossSales: 128450000,
  netSales: 120000000,
  totalOrders: 342,
  aov: 375000,
  pendingFulfillment: 18,
  salesTrend: [
    {
      date: "2026-11-01",
      label: "01/11",
      grossSales: 1000000,
      netSales: 900000,
      orderCount: 4,
    },
  ],
  lowStockItems: [
    {
      variantId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      productId: "1c2d3e4f-5061-4273-8495-a6b6c7d8e0f1",
      productTitle: "Áo Thun Basic",
      variantTitle: null,
      sku: "AT-WHT-M",
      inventoryQuantity: 2,
      locationName: "Kho Quận 1",
      locationId: null,
      imageUrl: null,
    },
  ],
  recentOrders: [
    {
      id: "2d3e4f50-6172-4384-8596-b7c8d9e0f1a2",
      orderNumber: "#1005",
      createdAt: "2026-11-01T07:30:00.000Z",
      status: "open",
      financialStatus: "paid",
      fulfillmentStatus: "unfulfilled",
      customerName: "Nguyễn Văn An",
      itemCount: 3,
      totalPrice: "420000.00",
    },
  ],
  topProducts: [
    {
      variantId: "3e4f5061-7283-4495-86a7-c8d9e0f1a2b3",
      productId: "4f506172-8394-4596-87b8-d9e0f1a2b3c4",
      productTitle: "Áo Thun Basic",
      variantTitle: null,
      sku: "AT-WHT-M",
      unitsSold: 42,
      totalRevenue: 16800000,
      imageUrl: null,
    },
  ],
  ...overrides,
});

const baseProps = {
  locale: "vi",
  t,
  onOpenInventory: vi.fn(),
  onOpenOrder: vi.fn(),
  onOpenOrders: vi.fn(),
  onOpenPendingFulfillment: vi.fn(),
};

describe("DashboardOverview", () => {
  it("renders the four KPI cards with the payload's numbers", () => {
    render(<DashboardOverview {...baseProps} summary={summary()} />);

    expect(screen.getByTestId("kpi-gross-value")).toHaveTextContent(
      "128.450.000 ₫",
    );
    expect(screen.getByTestId("kpi-orders-value")).toHaveTextContent("342");
    expect(screen.getByTestId("kpi-aov-value")).toHaveTextContent("375.000 ₫");
    expect(screen.getByTestId("kpi-pending-value")).toHaveTextContent(
      "18 · dashboard.kpi_pending_unit",
    );
  });

  it("renders every widget the financial payload can feed", () => {
    render(<DashboardOverview {...baseProps} summary={summary()} />);

    expect(screen.getByTestId("sales-trend-card")).toBeInTheDocument();
    expect(screen.getByTestId("low-stock-card")).toBeInTheDocument();
    expect(screen.getByTestId("recent-orders-card")).toBeInTheDocument();
    expect(screen.getByTestId("top-products-card")).toBeInTheDocument();
  });

  it("sends the pending card action to the unfulfilled queue", async () => {
    const user = userEvent.setup();
    const onOpenPendingFulfillment = vi.fn();

    render(
      <DashboardOverview
        {...baseProps}
        onOpenPendingFulfillment={onOpenPendingFulfillment}
        summary={summary()}
      />,
    );

    await user.click(screen.getByTestId("kpi-pending-action"));

    expect(onOpenPendingFulfillment).toHaveBeenCalledTimes(1);
  });

  it("shows placeholders with no numbers at all while loading", () => {
    const { container } = render(
      <DashboardOverview {...baseProps} summary={null} loading />,
    );

    expect(screen.getByTestId("kpi-gross-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("kpi-gross-value")).toBeNull();

    // A skeleton must not leak a value: "0 ₫" while loading would be a number
    // the server never sent.
    expect(container.textContent).not.toContain("₫");
  });

  it("keeps the chart and the stock card mounted while loading", () => {
    render(<DashboardOverview {...baseProps} summary={null} loading />);

    expect(screen.getByTestId("sales-trend")).toBeInTheDocument();
    expect(screen.getByTestId("low-stock-card")).toBeInTheDocument();
    expect(screen.getByTestId("recent-orders-card")).toBeInTheDocument();
    expect(screen.getByTestId("top-products-card")).toBeInTheDocument();
  });
});
