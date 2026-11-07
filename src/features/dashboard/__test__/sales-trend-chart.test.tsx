import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { DashboardSalesTrendItem } from "@/orpc/schema/dashboard";

import { SalesTrendChart } from "../components/sales-trend-chart";

const t = (key: string): string => key;

const bucket = (
  overrides: Partial<DashboardSalesTrendItem> = {},
): DashboardSalesTrendItem => ({
  date: "2026-11-01",
  label: "01/11",
  grossSales: 1000000,
  netSales: 900000,
  orderCount: 4,
  ...overrides,
});

describe("SalesTrendChart", () => {
  it("draws one bucket per day with the revenue series selected by default", () => {
    render(
      <SalesTrendChart
        items={[
          bucket({ date: "2026-11-01", label: "01/11", grossSales: 500000 }),
          bucket({ date: "2026-11-02", label: "02/11", grossSales: 1000000 }),
        ]}
        locale="vi"
        t={t}
      />,
    );

    expect(screen.getByTestId("sales-trend")).toHaveAttribute(
      "data-series",
      "revenue",
    );
    expect(screen.getAllByTestId("trend-bucket")).toHaveLength(2);
    expect(screen.getByTestId("trend-series-revenue")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Half the max is half the plot height (180px).
    const bars = screen.getAllByTestId("trend-bar");
    expect(bars[0]).toHaveStyle({ height: "90px" });
    expect(bars[1]).toHaveStyle({ height: "180px" });
  });

  it("switches the bars to order counts without hiding the revenue", async () => {
    const user = userEvent.setup();

    render(
      <SalesTrendChart
        items={[bucket({ grossSales: 1000000, orderCount: 5 })]}
        locale="vi"
        t={t}
      />,
    );

    await user.click(screen.getByTestId("trend-series-orders"));

    expect(screen.getByTestId("sales-trend")).toHaveAttribute(
      "data-series",
      "orders",
    );
    expect(screen.getByTestId("trend-bar")).toHaveAttribute("data-value", "5");
    expect(screen.getByTestId("trend-series-orders")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // The revenue is still announced for that bucket, so the toggle changes the
    // emphasis rather than the data.
    expect(screen.getByTestId("trend-bucket").getAttribute("aria-label")).toBe(
      "01/11: 1.000.000 ₫ · 5",
    );
  });

  it("keeps the plot height while loading and while empty", () => {
    const { rerender } = render(
      <SalesTrendChart items={[]} locale="vi" t={t} loading />,
    );

    expect(screen.getByTestId("sales-trend").className).toContain("h-[260px]");
    expect(screen.queryByTestId("trend-bucket")).toBeNull();

    rerender(<SalesTrendChart items={[]} locale="vi" t={t} />);

    expect(screen.getByTestId("sales-trend").className).toContain("h-[260px]");
    expect(screen.getByTestId("sales-trend-empty")).toBeInTheDocument();
    expect(screen.getByText("dashboard.trend_empty_title")).toBeInTheDocument();
  });

  it("does not label every one of 30 daily buckets", () => {
    const items = Array.from({ length: 30 }, (_, index) =>
      bucket({
        date: `2026-11-${String(index + 1).padStart(2, "0")}`,
        label: `0${index + 1}/11`,
      }),
    );

    render(<SalesTrendChart items={items} locale="vi" t={t} />);

    // Every 5th label plus the first one: 6 of 30, so the axis stays readable.
    expect(screen.getAllByText(/11$/)).toHaveLength(6);
  });
});
