import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Location } from "@/orpc/schema/inventory";
import type { OrderDetail } from "@/orpc/schema/order";

import { OrderDetailPage } from "../detail";
import type { OrderDetailPageProps } from "../detail";

const t = (key: string): string => key;

const location = (overrides: Partial<Location> = {}): Location => ({
  id: "53fc427c-1d2e-4b3a-8c4d-9e0f1a2b3c4d",
  name: "Kho HCM",
  addressLine1: null,
  addressLine2: null,
  city: null,
  country: "VN",
  isActive: true,
  isFulfillmentOrigin: true,
  createdAt: "2026-10-01T00:00:00.000Z",
  updatedAt: "2026-10-01T00:00:00.000Z",
  ...overrides,
});

const LOCATIONS: readonly Location[] = [
  location(),
  location({
    id: "64ad538d-2e3f-4c4b-9d5e-0f1a2b3c4d5e",
    name: "Kho cũ",
    isActive: false,
  }),
];

const order = (overrides: Partial<OrderDetail> = {}): OrderDetail => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  orderNumber: "#1001",
  customerId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  customerName: "Nguyễn Văn An",
  customerPhone: "0901234567",
  customerEmail: "an@example.com",
  status: "open",
  financialStatus: "paid",
  fulfillmentStatus: "unfulfilled",
  currency: "VND",
  subtotalPrice: "420000.00",
  totalDiscounts: "20000.00",
  totalTax: "0.00",
  totalShipping: "30000.00",
  totalPrice: "430000.00",
  paymentMethod: "cod",
  discountCode: null,
  notes: null,
  shippingAddress: "12 Lê Lợi, HCM",
  billingAddress: null,
  cancelReason: null,
  cancelledAt: null,
  createdAt: "2026-11-01T07:30:00.000Z",
  updatedAt: "2026-11-01T07:30:00.000Z",
  items: [
    {
      id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "3e4f5a6b-7c80-4382-8596-d7e8f9a0b1c2",
      productTitle: "Áo thun Cotton",
      variantTitle: "S",
      sku: "AT-001-S",
      unitPrice: "140000.00",
      quantity: 3,
      fulfilledQuantity: 0,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
  ],
  refunds: [],
  fulfillments: [],
  ...overrides,
});

const renderPage = (
  overrides: Partial<OrderDetail> = {},
  page: Partial<OrderDetailPageProps> = {},
) => (
  <OrderDetailPage
    order={order(overrides)}
    locations={LOCATIONS}
    locale="vi"
    t={t}
    canWrite
    canManage
    fulfil={{ open: false, saving: false, error: null }}
    onBack={vi.fn()}
    onOpenFulfill={vi.fn()}
    onCloseFulfill={vi.fn()}
    onFulfill={vi.fn()}
    onOpenRefund={vi.fn()}
    onCloseRefund={vi.fn()}
    onRefund={vi.fn()}
    onOpenCancel={vi.fn()}
    onCloseCancel={vi.fn()}
    onCancel={vi.fn()}
    onOpenArchive={vi.fn()}
    onCloseArchive={vi.fn()}
    onArchive={vi.fn()}
    {...page}
  />
);

const renderDetail = (
  overrides: Partial<OrderDetail> = {},
  page: Partial<OrderDetailPageProps> = {},
) => render(renderPage(overrides, page));

describe("OrderDetailPage", () => {
  it("names the screen with exactly one h1 (TASK-15.11)", () => {
    renderDetail();

    const headings = screen.getAllByRole("heading", { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("#1001");
  });

  it("shows the three statuses as three separate badges", () => {
    renderDetail();

    expect(screen.getByTestId("order-detail-status")).toHaveTextContent(
      "orders.status.open",
    );
    expect(screen.getByTestId("order-detail-financial")).toHaveTextContent(
      "orders.financial.paid",
    );
    expect(screen.getByTestId("order-detail-fulfillment")).toHaveTextContent(
      "orders.fulfillment.unfulfilled",
    );
  });

  it("renders the item snapshot and its line total", () => {
    renderDetail();

    expect(screen.getByText("Áo thun Cotton")).toBeInTheDocument();
    expect(screen.getByText("AT-001-S")).toBeInTheDocument();
    // 140.000 × 3 — scoped to the items table, because the subtotal row shows
    // the same figure.
    expect(
      within(screen.getByTestId("order-items")).getByText("420.000 ₫"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("order-total")).toHaveTextContent("430.000 ₫");
  });

  it("shows the shipping snapshot and, when present, the refunds", () => {
    const { rerender } = renderDetail();

    expect(screen.getByTestId("order-shipping-address")).toHaveTextContent(
      "12 Lê Lợi, HCM",
    );

    rerender(
      renderPage({
        financialStatus: "partially_refunded",
        refunds: [
          {
            id: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
            orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
            staffId: null,
            amount: "30000.00",
            reason: "Hàng lỗi",
            restocked: true,
            createdAt: "2026-11-02T07:30:00.000Z",
          },
        ],
      }),
    );

    expect(screen.getByTestId("order-refund-row")).toBeInTheDocument();
    // 430.000 − 30.000
    expect(screen.getByTestId("order-refundable")).toHaveTextContent(
      "400.000 ₫",
    );
  });

  it("goes back to the list from the header", async () => {
    const onBack = vi.fn();

    render(renderPage({}, { onBack }));

    await userEvent.click(screen.getByLabelText("orders.back_to_list"));

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("renders a shipment from the same payload, resolving lines against the items", () => {
    renderDetail({
      fulfillments: [
        {
          id: "7bcd6f9e-4a5b-4d6c-8e7f-1a2b3c4d5e6f",
          status: "success",
          trackingCompany: "GHN",
          trackingNumber: "GHN-9911",
          locationId: "53fc427c-1d2e-4b3a-8c4d-9e0f1a2b3c4d",
          locationName: "Kho HCM",
          createdAt: "2026-11-01T09:00:00.000Z",
          items: [
            {
              id: "8cde70af-5b6c-4e7d-9f80-2a3b4c5d6e7f",
              orderItemId: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
              quantity: 2,
              createdAt: "2026-11-01T09:00:00.000Z",
            },
          ],
        },
      ],
    });

    const row = screen.getByTestId("order-shipment-row");

    expect(screen.getByTestId("order-shipment-tracking")).toHaveTextContent(
      "GHN-9911",
    );
    expect(row).toHaveTextContent("Kho HCM");
    // The line is resolved through `orderItemId` → `items[].id`, so the snapshot
    // title and SKU come from the order itself.
    expect(row).toHaveTextContent("Áo thun Cotton");
    expect(row).toHaveTextContent("AT-001-S");
    expect(row).toHaveTextContent("×2");
  });

  it("shows no shipments block at all for an order nothing has shipped on", () => {
    renderDetail();

    expect(screen.queryByTestId("order-shipment-row")).not.toBeInTheDocument();
  });

  it("offers fulfil only while something is still unshipped", () => {
    const unfulfilled = renderDetail();
    expect(screen.getByTestId("order-fulfill-open")).toBeInTheDocument();
    unfulfilled.unmount();

    renderDetail({ fulfillmentStatus: "partially_fulfilled" });
    expect(screen.getByTestId("order-fulfill-open")).toBeInTheDocument();
  });

  it("hides fulfil when the order is fulfilled or closed", () => {
    const fulfilled = renderDetail({ fulfillmentStatus: "fulfilled" });
    expect(screen.queryByTestId("order-fulfill-open")).not.toBeInTheDocument();
    fulfilled.unmount();

    renderDetail({ status: "cancelled" });
    expect(screen.queryByTestId("order-fulfill-open")).not.toBeInTheDocument();
  });

  it("hides fulfil for a role without orders:write", () => {
    renderDetail({}, { canWrite: false });

    expect(screen.queryByTestId("order-fulfill-open")).not.toBeInTheDocument();
  });

  it("asks the route to open the fulfil dialog", async () => {
    const onOpenFulfill = vi.fn();

    render(renderPage({}, { onOpenFulfill }));

    await userEvent.click(screen.getByTestId("order-fulfill-open"));

    expect(onOpenFulfill).toHaveBeenCalledTimes(1);
  });

  it("offers refund on a paid order with a balance left", () => {
    renderDetail();

    expect(screen.getByTestId("order-refund-open")).toBeInTheDocument();
  });

  it("offers no refund on an unpaid order", () => {
    renderDetail({ financialStatus: "pending" });

    expect(screen.queryByTestId("order-refund-open")).not.toBeInTheDocument();
  });

  it("offers no refund once the balance is gone", () => {
    renderDetail({
      financialStatus: "refunded",
      refunds: [
        {
          id: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
          orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
          staffId: null,
          amount: "430000.00",
          reason: "damaged",
          restocked: false,
          createdAt: "2026-11-02T07:30:00.000Z",
        },
      ],
    });

    expect(screen.queryByTestId("order-refund-open")).not.toBeInTheDocument();
  });

  it("offers cancel only while nothing has shipped", () => {
    const unshipped = renderDetail();
    expect(screen.getByTestId("order-cancel-open")).toBeInTheDocument();
    unshipped.unmount();

    renderDetail({ fulfillmentStatus: "partially_fulfilled" });
    expect(screen.queryByTestId("order-cancel-open")).not.toBeInTheDocument();
  });

  it("offers archive only on a fulfilled order with settled money", () => {
    renderDetail({ fulfillmentStatus: "fulfilled", financialStatus: "paid" });
    expect(screen.getByTestId("order-archive-open")).toBeInTheDocument();
  });

  it("offers no archive while money is still pending", () => {
    renderDetail({
      fulfillmentStatus: "fulfilled",
      financialStatus: "pending",
    });

    expect(screen.queryByTestId("order-archive-open")).not.toBeInTheDocument();
  });

  it("hides refund, cancel and archive from a role the server refuses", () => {
    renderDetail({}, { canManage: false });

    expect(screen.queryByTestId("order-refund-open")).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-cancel-open")).not.toBeInTheDocument();
    expect(screen.queryByTestId("order-archive-open")).not.toBeInTheDocument();
    // `fulfillment` keeps the fulfil button: it holds orders:write and the
    // server allows it there.
    expect(screen.getByTestId("order-fulfill-open")).toBeInTheDocument();
  });

  it("translates a stored refund reason code on the refund row", () => {
    renderDetail({
      financialStatus: "partially_refunded",
      refunds: [
        {
          id: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
          orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
          staffId: null,
          amount: "30000.00",
          reason: "damaged",
          restocked: true,
          createdAt: "2026-11-02T07:30:00.000Z",
        },
      ],
    });

    expect(screen.getByTestId("order-refund-row")).toHaveTextContent(
      "orders.refund.reason_damaged",
    );
  });

  it("opens the refund dialog from the header", async () => {
    const onOpenRefund = vi.fn();

    render(renderPage({}, { onOpenRefund }));

    await userEvent.click(screen.getByTestId("order-refund-open"));

    expect(onOpenRefund).toHaveBeenCalledTimes(1);
  });

  it("lets the items column shrink so the table scrolls inside the card", () => {
    const { container } = renderDetail();

    // jsdom has no layout engine, so the 390px geometry is guarded by
    // `e2e/pages.spec.ts`. This pins the one class that geometry depends on:
    // with the default `min-width: auto` the grid item sizes to the items
    // table's min-content (~493px) and drags the whole page past 390
    // (TASK-15.19).
    const grid = container.querySelector(
      'main[data-testid="order-detail"] > div.grid',
    );

    expect(grid?.firstElementChild?.className).toContain("min-w-0");
  });
});
