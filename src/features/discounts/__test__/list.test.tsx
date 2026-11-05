import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DiscountItem } from "@/orpc/schema/discount";

import { DiscountList } from "../list";

const t = (key: string): string => key;

const item = (overrides: Partial<DiscountItem> = {}): DiscountItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  title: "Flash sale tháng 11",
  code: "FLASH20",
  isAutomatic: false,
  type: "percentage",
  value: "20",
  appliesTo: "all_products",
  targetIds: [],
  minRequirementType: "minimum_amount",
  minRequirementValue: "200000",
  usageLimitTotal: 100,
  usageLimitPerCustomer: 1,
  isActive: true,
  status: "active",
  timesUsed: 7,
  startDate: "2026-11-01T00:00:00.000Z",
  endDate: "2026-11-30T23:59:59.000Z",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

const NOW = new Date("2026-11-15T00:00:00.000Z");

describe("DiscountList", () => {
  it("renders the code in monospace, the value, the minimum and the usage", () => {
    render(<DiscountList items={[item()]} locale="vi" now={NOW} t={t} />);

    expect(screen.getAllByTestId("discount-row")).toHaveLength(1);
    expect(screen.getByTestId("discount-code")).toHaveTextContent("FLASH20");
    expect(screen.getByText("-20%")).toBeInTheDocument();
    // `t` returns the key in tests, so the money lives in the model test; here
    // the assertion is that the minimum column renders the amount label at all.
    expect(
      screen.getByText("discounts.min_amount", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("discount-used")).toHaveTextContent("7 / 100");
  });

  it("derives the badge instead of trusting the payload's status", () => {
    // The server said "active" when the page was requested; the window has since
    // closed. A stored status column could not know that.
    render(
      <DiscountList
        items={[
          item({
            status: "active",
            endDate: "2026-11-10T00:00:00.000Z",
          }),
        ]}
        locale="vi"
        now={NOW}
        t={t}
      />,
    );

    expect(screen.getByTestId("discount-status")).toHaveTextContent(
      "discounts.status.expired",
    );
  });

  it("shows the scheduled and disabled states the helper returns", () => {
    const { rerender } = render(
      <DiscountList
        items={[item({ startDate: "2026-12-01T00:00:00.000Z" })]}
        locale="vi"
        now={NOW}
        t={t}
      />,
    );

    expect(screen.getByTestId("discount-status")).toHaveTextContent(
      "discounts.status.scheduled",
    );

    rerender(
      <DiscountList
        items={[item({ isActive: false })]}
        locale="vi"
        now={NOW}
        t={t}
      />,
    );

    expect(screen.getByTestId("discount-status")).toHaveTextContent(
      "discounts.status.disabled",
    );
  });

  it("renders an unlimited usage limit as the infinity label", () => {
    render(
      <DiscountList
        items={[item({ usageLimitTotal: null, timesUsed: 50 })]}
        locale="vi"
        now={NOW}
        t={t}
      />,
    );

    expect(screen.getByTestId("discount-used")).toHaveTextContent(
      "50 / discounts.unlimited",
    );
  });

  it("offers to clear filters only when a filter produced no rows", () => {
    const onClearFilters = vi.fn();

    render(
      <DiscountList
        items={[]}
        locale="vi"
        hasFilters
        t={t}
        onClearFilters={onClearFilters}
      />,
    );

    screen.getByText("discounts.clear_filters").click();
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("shows the setup empty state and skeletons", () => {
    const { rerender } = render(<DiscountList items={[]} locale="vi" t={t} />);

    expect(screen.getByText("discounts.empty_title")).toBeInTheDocument();

    rerender(<DiscountList items={[]} locale="vi" loading t={t} />);

    expect(screen.getByTestId("discounts-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("discounts-empty")).not.toBeInTheDocument();
  });
});
