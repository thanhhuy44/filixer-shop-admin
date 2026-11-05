import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { DashboardTopProduct } from "@/orpc/schema/dashboard";

import { TopProductsCard } from "../components/top-products-card";

const t = (key: string): string => key;

const product = (
  overrides: Partial<DashboardTopProduct> = {},
): DashboardTopProduct => ({
  variantId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  productId: "1c2d3e4f-5061-4273-8495-a6b7c8d9e0f1",
  productTitle: "Áo Thun Basic",
  variantTitle: "Trắng / M",
  sku: "AT-WHT-M",
  unitsSold: 42,
  totalRevenue: 16800000,
  imageUrl: null,
  ...overrides,
});

describe("TopProductsCard", () => {
  it("ranks the rows in the order the procedure returned them", () => {
    render(
      <TopProductsCard
        items={[
          product({
            variantId: "a",
            productTitle: "Áo Thun Basic",
            unitsSold: 42,
          }),
          product({
            variantId: "b",
            productTitle: "Quần Jean",
            sku: "QJ-XL",
            unitsSold: 30,
            totalRevenue: 12000000,
          }),
        ]}
        locale="vi"
        t={t}
      />,
    );

    const ranks = screen.getAllByTestId("top-product-rank");
    expect(ranks[0]).toHaveTextContent("#1");
    expect(ranks[1]).toHaveTextContent("#2");

    expect(screen.getAllByTestId("top-product-row")).toHaveLength(2);
    expect(screen.getByText("42 · dashboard.top_units")).toBeInTheDocument();
    expect(screen.getByText("16.800.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("12.000.000 ₫")).toBeInTheDocument();
  });

  it("falls back to a placeholder when a variant has no SKU", () => {
    render(
      <TopProductsCard items={[product({ sku: null })]} locale="vi" t={t} />,
    );

    expect(screen.getByText("dashboard.stock_no_sku")).toBeInTheDocument();
  });

  it("has an empty state and a loading state", () => {
    const { rerender } = render(
      <TopProductsCard items={[]} locale="vi" t={t} />,
    );

    expect(screen.getByTestId("top-products-empty")).toBeInTheDocument();
    expect(screen.getByText("dashboard.top_empty_title")).toBeInTheDocument();

    rerender(<TopProductsCard items={[]} locale="vi" t={t} loading />);

    expect(screen.queryByTestId("top-products-empty")).toBeNull();
    expect(screen.queryByTestId("top-product-row")).toBeNull();
  });
});
