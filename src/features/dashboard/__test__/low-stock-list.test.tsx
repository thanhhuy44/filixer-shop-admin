import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { DashboardLowStockItem } from "@/orpc/schema/dashboard";

import { LowStockList } from "../components/low-stock-list";

const t = (key: string): string => key;

const item = (
  overrides: Partial<DashboardLowStockItem> = {},
): DashboardLowStockItem => ({
  variantId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  productId: "1c2d3e4f-5061-4273-8495-a6b7c8d9e0f1",
  productTitle: "Áo Thun Basic",
  variantTitle: "Trắng / M",
  sku: "AT-WHT-M",
  inventoryQuantity: 4,
  locationName: "Kho Quận 1",
  locationId: "2d3e4f50-6172-4384-8596-b7c8d9e0f1a2",
  imageUrl: null,
  ...overrides,
});

describe("LowStockList", () => {
  it("shows the variant, the SKU with its location and the low-stock badge", () => {
    render(<LowStockList items={[item()]} t={t} />);

    expect(screen.getByTestId("low-stock-count")).toHaveTextContent("1");
    expect(screen.getAllByTestId("low-stock-row")).toHaveLength(1);
    expect(screen.getByText("Áo Thun Basic — Trắng / M")).toBeInTheDocument();
    expect(screen.getByText("AT-WHT-M • Kho Quận 1")).toBeInTheDocument();
    expect(screen.getByTestId("low-stock-badge")).toHaveTextContent(
      "4 · dashboard.stock_low",
    );
  });

  it("distinguishes a stockout from a low level", () => {
    render(<LowStockList items={[item({ inventoryQuantity: 0 })]} t={t} />);

    const badge = screen.getByTestId("low-stock-badge");

    expect(badge).toHaveTextContent("0 · dashboard.stock_out");
    expect(badge.className).toContain("text-destructive");
  });

  it("falls back when the variant has no SKU or location", () => {
    render(
      <LowStockList
        items={[item({ sku: null, locationName: null, variantTitle: null })]}
        t={t}
      />,
    );

    expect(screen.getByText("Áo Thun Basic")).toBeInTheDocument();
    expect(
      screen.getByText("dashboard.stock_no_sku • dashboard.stock_no_location"),
    ).toBeInTheDocument();
  });

  it("hands the SKU to the adjust action", async () => {
    const user = userEvent.setup();
    const onAdjust = vi.fn();

    render(<LowStockList items={[item()]} t={t} onAdjust={onAdjust} />);

    await user.click(screen.getByTestId("low-stock-adjust"));

    expect(onAdjust).toHaveBeenCalledWith("AT-WHT-M");
  });

  it("renders no adjust button when the screen cannot act on a SKU", () => {
    render(<LowStockList items={[item({ sku: null })]} t={t} />);

    expect(screen.queryByTestId("low-stock-adjust")).toBeNull();
  });

  it("has a real empty state, not an empty card", () => {
    render(<LowStockList items={[]} t={t} />);

    expect(screen.getByTestId("low-stock-empty")).toBeInTheDocument();
    expect(screen.getByText("dashboard.stock_empty_title")).toBeInTheDocument();
    expect(screen.getByTestId("low-stock-count")).toHaveTextContent("0");
  });

  it("keeps four placeholder rows while loading", () => {
    render(<LowStockList items={[]} t={t} loading />);

    expect(screen.getByTestId("low-stock-count")).toHaveTextContent("—");
    expect(screen.queryByTestId("low-stock-empty")).toBeNull();
    expect(screen.queryByTestId("low-stock-row")).toBeNull();
  });
});
