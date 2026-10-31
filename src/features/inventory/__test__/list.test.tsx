import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import { InventoryList } from "../list";
import { LOW_STOCK_THRESHOLD } from "../model";

const t = (key: string): string => key;

const locationOne = "3f1c2a4e-8b7d-4c1a-9f2e-5d6b7c8a9e10";
const locationTwo = "7c9d1e2f-3a4b-4c5d-8e9f-0a1b2c3d4e5f";

const item = (
  overrides: Partial<InventoryLevelItem> = {},
): InventoryLevelItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  variantId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  locationId: locationOne,
  productId: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
  productTitle: "Oversized Hoodie",
  imageUrl: null,
  variantLabel: "Đen / L",
  sku: "HOODIE-BLK-L",
  barcode: null,
  quantity: 12,
  committed: 0,
  available: 12,
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

describe("InventoryList", () => {
  it("renders a row per level with the location name resolved from the map", () => {
    render(
      <InventoryList
        items={[item(), item({ id: "x", locationId: locationTwo })]}
        locationLabels={{ [locationOne]: "Quận 1", [locationTwo]: "Miền Bắc" }}
        t={t}
      />,
    );

    expect(screen.getAllByTestId("inventory-row")).toHaveLength(2);
    expect(screen.getByText("Quận 1")).toBeInTheDocument();
    expect(screen.getByText("Miền Bắc")).toBeInTheDocument();
    expect(screen.getAllByText("HOODIE-BLK-L")).toHaveLength(2);
  });

  it("falls back to the multi-location label when the id is unknown", () => {
    render(<InventoryList items={[item()]} locationLabels={{}} t={t} />);

    expect(screen.getByText("inventory.multi_location")).toBeInTheDocument();
  });

  it("marks healthy rows as plain text and unbuckets nothing", () => {
    render(
      <InventoryList
        items={[item({ available: LOW_STOCK_THRESHOLD + 1 })]}
        locationLabels={{ [locationOne]: "Quận 1" }}
        t={t}
      />,
    );

    expect(screen.getByTestId("inventory-row")).toHaveAttribute(
      "data-stock-level",
      "in",
    );
    expect(
      screen.queryByText("inventory.stock_level.low"),
    ).not.toBeInTheDocument();
  });

  it("badges low, out and negative rows with distinct levels", () => {
    render(
      <InventoryList
        items={[
          item({ id: "a", available: 3 }),
          item({ id: "b", available: 0 }),
          item({ id: "c", available: -2 }),
        ]}
        locationLabels={{ [locationOne]: "Quận 1" }}
        t={t}
      />,
    );

    const rows = screen.getAllByTestId("inventory-row");

    expect(rows.map((row) => row.getAttribute("data-stock-level"))).toEqual([
      "low",
      "out",
      "negative",
    ]);
    expect(screen.getByText("inventory.stock_level.out")).toBeInTheDocument();
    expect(
      screen.getByText("inventory.stock_level.negative"),
    ).toBeInTheDocument();
  });

  it("offers to clear filters only when a filter produced no rows", () => {
    const onClearFilters = vi.fn();

    render(
      <InventoryList
        items={[]}
        locationLabels={{}}
        hasFilters
        t={t}
        onClearFilters={onClearFilters}
      />,
    );

    screen.getByText("inventory.clear_filters").click();
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("shows the setup empty state when there is nothing to filter", () => {
    render(<InventoryList items={[]} locationLabels={{}} t={t} />);

    expect(screen.getByText("inventory.empty_title")).toBeInTheDocument();
    expect(
      screen.queryByText("inventory.clear_filters"),
    ).not.toBeInTheDocument();
  });

  it("shows skeleton rows while loading instead of an empty state", () => {
    render(<InventoryList items={[]} locationLabels={{}} loading t={t} />);

    expect(screen.getByTestId("inventory-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("inventory-empty")).not.toBeInTheDocument();
  });
});
