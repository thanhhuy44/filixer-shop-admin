import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { OpsSummaryOutput } from "@/orpc/schema/dashboard";

import { DashboardOps } from "../ops";

const t = (key: string): string => key;

const ops = (overrides: Partial<OpsSummaryOutput> = {}): OpsSummaryOutput => ({
  pendingFulfillment: 18,
  totalOrders: 342,
  lowStockItems: [
    {
      variantId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      productId: "1c2d3e4f-5061-4273-8495-a6b6c7d8e0f1",
      productTitle: "Áo Thun Basic",
      variantTitle: null,
      sku: "AT-WHT-M",
      inventoryQuantity: 0,
      locationName: "Kho Quận 1",
      locationId: null,
      imageUrl: null,
    },
  ],
  ...overrides,
});

const baseProps = {
  t,
  onOpenInventory: vi.fn(),
  onOpenPendingFulfillment: vi.fn(),
  onOpenOrders: vi.fn(),
};

describe("DashboardOps", () => {
  it("renders the three operational widgets the payload contains", () => {
    render(<DashboardOps {...baseProps} summary={ops()} />);

    expect(screen.getByTestId("ops-pending-value")).toHaveTextContent(
      "18 · dashboard.kpi_pending_unit",
    );
    expect(screen.getByTestId("ops-orders-value")).toHaveTextContent("342");
    expect(screen.getByTestId("low-stock-card")).toBeInTheDocument();
    expect(screen.getByTestId("low-stock-row")).toBeInTheDocument();
  });

  it("renders no money at all — the widgets are absent, not masked", () => {
    const { container } = render(
      <DashboardOps {...baseProps} summary={ops()} />,
    );

    // The whole point of the separate procedure: a fulfillment session must not
    // receive a revenue figure, so none can appear in the DOM — not even a
    // blurred or dashed placeholder that would imply one is loading.
    expect(container.textContent).not.toContain("₫");
    expect(screen.queryByTestId("kpi-gross")).toBeNull();
    expect(screen.queryByTestId("kpi-aov")).toBeNull();
    expect(screen.queryByTestId("sales-trend-card")).toBeNull();
    expect(screen.queryByTestId("top-products-card")).toBeNull();
    expect(screen.queryByTestId("recent-orders-card")).toBeNull();
  });

  it("sends the pending card to the unfulfilled queue", async () => {
    const user = userEvent.setup();
    const onOpenPendingFulfillment = vi.fn();

    render(
      <DashboardOps
        {...baseProps}
        onOpenPendingFulfillment={onOpenPendingFulfillment}
        summary={ops()}
      />,
    );

    await user.click(screen.getByTestId("ops-pending-action"));

    expect(onOpenPendingFulfillment).toHaveBeenCalledTimes(1);
  });

  it("still renders no money while loading", () => {
    const { container } = render(
      <DashboardOps {...baseProps} summary={null} loading />,
    );

    expect(screen.getByTestId("ops-pending-loading")).toBeInTheDocument();
    expect(container.textContent).not.toContain("₫");
  });
});
