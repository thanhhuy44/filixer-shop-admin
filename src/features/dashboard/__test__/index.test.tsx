import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type {
  DashboardSummaryOutput,
  OpsSummaryOutput,
} from "@/orpc/schema/dashboard";

import { DashboardPage } from "..";
import type { DashboardQueryState } from "..";
import type { DashboardQueryFlags } from "../model";

const t = (key: string): string => key;

const financeFlags: DashboardQueryFlags = { summary: true, opsSummary: false };
const opsFlags: DashboardQueryFlags = { summary: false, opsSummary: true };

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

const idle = <TData,>(): DashboardQueryState<TData> => ({
  isPending: false,
  isError: false,
  isFetching: false,
  refetch: vi.fn(),
  data: undefined,
});

const pending = <TData,>(): DashboardQueryState<TData> => ({
  isPending: true,
  isError: false,
  isFetching: true,
  refetch: vi.fn(),
  data: undefined,
});

const failed = <TData,>(): DashboardQueryState<TData> => ({
  isPending: false,
  isError: true,
  isFetching: false,
  refetch: vi.fn(),
  data: undefined,
});

const baseProps = {
  search: { period: "7d" as const },
  locale: "vi",
  t,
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
      <DashboardPage
        {...baseProps}
        flags={financeFlags}
        summary={summary}
        ops={null}
        summaryState={idle<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("dashboard-overview")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-ops")).toBeNull();
    expect(screen.getByTestId("dashboard-live")).toBeInTheDocument();
  });

  it("renders the operational body and no financial widget otherwise", () => {
    const { container } = render(
      <DashboardPage
        {...baseProps}
        flags={opsFlags}
        summary={null}
        ops={ops}
        summaryState={idle<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("dashboard-ops")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-overview")).toBeNull();
    expect(container.textContent).not.toContain("₫");
  });

  it("follows the financial query's state, not the ops query's", () => {
    // The case that used to be invisible: a query with `enabled: false` is
    // `isPending` forever, so picking the wrong one shows a skeleton that never
    // resolves and never surfaces the outage.
    render(
      <DashboardPage
        {...baseProps}
        flags={financeFlags}
        summary={null}
        ops={null}
        summaryState={pending<DashboardSummaryOutput>()}
        opsState={failed<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("kpi-gross-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("backend-error")).toBeNull();
  });

  it("follows the ops query's state for an operations role", () => {
    render(
      <DashboardPage
        {...baseProps}
        flags={opsFlags}
        summary={null}
        ops={null}
        summaryState={failed<DashboardSummaryOutput>()}
        opsState={pending<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("ops-pending-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("backend-error")).toBeNull();
  });

  it("renders the outage card instead of the widgets, and does not claim to be live", () => {
    render(
      <DashboardPage
        {...baseProps}
        flags={financeFlags}
        summary={null}
        ops={null}
        summaryState={failed<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("backend-error")).toBeInTheDocument();
    expect(screen.queryByTestId("dashboard-overview")).toBeNull();
    expect(screen.queryByTestId("dashboard-live")).toBeNull();
  });

  it("retries the query that actually failed", async () => {
    const user = userEvent.setup();
    const summaryState = failed<DashboardSummaryOutput>();
    const opsState = failed<OpsSummaryOutput>();

    render(
      <DashboardPage
        {...baseProps}
        flags={opsFlags}
        summary={null}
        ops={null}
        summaryState={summaryState}
        opsState={opsState}
      />,
    );

    await user.click(screen.getByTestId("backend-error-retry"));

    expect(opsState.refetch).toHaveBeenCalledTimes(1);
    expect(summaryState.refetch).not.toHaveBeenCalled();
  });

  it("does not claim to be live while the first payload is still loading", () => {
    render(
      <DashboardPage
        {...baseProps}
        flags={financeFlags}
        summary={null}
        ops={null}
        summaryState={pending<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.queryByTestId("dashboard-live")).toBeNull();
    expect(screen.getByTestId("kpi-gross-loading")).toBeInTheDocument();
  });

  it("keeps the period control on both bodies", () => {
    const { rerender } = render(
      <DashboardPage
        {...baseProps}
        flags={financeFlags}
        summary={summary}
        ops={null}
        summaryState={idle<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("dashboard-filter")).toBeInTheDocument();

    rerender(
      <DashboardPage
        {...baseProps}
        flags={opsFlags}
        summary={null}
        ops={ops}
        summaryState={idle<DashboardSummaryOutput>()}
        opsState={idle<OpsSummaryOutput>()}
      />,
    );

    expect(screen.getByTestId("dashboard-filter")).toBeInTheDocument();
  });
});
