import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type {
  DashboardSummaryOutput,
  OpsSummaryOutput,
} from "@/orpc/schema/dashboard";

import { DashboardPage } from "..";

const t = (key: string): string => key;

const summary: DashboardSummaryOutput = {
  grossSales: 128450000,
  netSales: 120000000,
  totalOrders: 342,
  aov: 375000,
  pendingFulfillment: 18,
  salesTrend: [],
  lowStockItems: [],
  recentOrders: [],
  topProducts: [],
};

const ops: OpsSummaryOutput = {
  pendingFulfillment: 18,
  totalOrders: 342,
  lowStockItems: [],
};

const baseProps = {
  search: { period: "7d" as const },
  locale: "vi",
  t,
  onRetry: vi.fn(),
  onPeriodChange: vi.fn(),
  onCustomRangeChange: vi.fn(),
  onOpenInventory: vi.fn(),
  onOpenOrder: vi.fn(),
  onOpenOrders: vi.fn(),
  onOpenPendingFulfillment: vi.fn(),
};

describe("DashboardPage", () => {
  it("renders the financial body for a role that may see financials", () => {
    render(
      <DashboardPage {...baseProps} financial summary={summary} ops={null} />,
    );

    expect(screen.getByTestId("dashboard-overview")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-ops")).toBeNull();
    expect(screen.getByTestId("dashboard-live")).toBeInTheDocument();
  });

  it("renders the operational body and no financial widget otherwise", () => {
    const { container } = render(
      <DashboardPage
        {...baseProps}
        financial={false}
        summary={null}
        ops={ops}
      />,
    );

    expect(screen.getByTestId("dashboard-ops")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-overview")).toBeNull();
    expect(container.textContent).not.toContain("₫");
  });

  it("renders the outage card instead of the widgets, and does not claim to be live", () => {
    render(
      <DashboardPage
        {...baseProps}
        financial
        summary={null}
        ops={null}
        error
      />,
    );

    expect(screen.getByTestId("backend-error")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-overview")).toBeNull();
    expect(screen.queryByTestId("dashboard-live")).toBeNull();
  });

  it("does not claim to be live while the first payload is still loading", () => {
    render(
      <DashboardPage
        {...baseProps}
        financial
        summary={null}
        ops={null}
        loading
      />,
    );

    expect(screen.queryByTestId("dashboard-live")).toBeNull();
    expect(screen.getByTestId("kpi-gross-loading")).toBeInTheDocument();
  });

  it("keeps the period control on both bodies", () => {
    const { rerender } = render(
      <DashboardPage {...baseProps} financial summary={summary} ops={null} />,
    );

    expect(screen.getByTestId("dashboard-filter")).toBeInTheDocument();

    rerender(
      <DashboardPage
        {...baseProps}
        financial={false}
        summary={null}
        ops={ops}
      />,
    );

    expect(screen.getByTestId("dashboard-filter")).toBeInTheDocument();
  });
});
