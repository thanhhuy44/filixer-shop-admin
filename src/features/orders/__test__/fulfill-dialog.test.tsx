import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Location } from "@/orpc/schema/inventory";
import type { OrderDetail } from "@/orpc/schema/order";

import { FulfillDialog } from "../components/fulfill-dialog";

const t = (key: string): string => key;

const LOCATION_ID = "53fc427c-1d2e-4b3a-8c4d-9e0f1a2b3c4d";
const LINE_TSHIRT = "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1";
const LINE_MUG = "3e4f5a6b-7c80-4382-8596-d7e8f9a0b1c2";

const LOCATIONS: readonly Location[] = [
  {
    id: LOCATION_ID,
    name: "Kho HCM",
    addressLine1: null,
    addressLine2: null,
    city: null,
    country: "VN",
    isActive: true,
    isFulfillmentOrigin: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
  },
  {
    id: "64ad538d-2e3f-4c4b-9d5e-0f1a2b3c4d5e",
    name: "Kho đã đóng",
    addressLine1: null,
    addressLine2: null,
    city: null,
    country: "VN",
    isActive: false,
    isFulfillmentOrigin: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
  },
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
  totalDiscounts: "0.00",
  totalTax: "0.00",
  totalShipping: "30000.00",
  totalPrice: "450000.00",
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
      id: LINE_TSHIRT,
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "4f5a6b7c-8d90-4393-8a07-e8f9a0b1c2d3",
      productTitle: "Áo thun Cotton",
      variantTitle: "S",
      sku: "AT-001-S",
      unitPrice: "140000.00",
      quantity: 3,
      fulfilledQuantity: 0,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
    {
      id: LINE_MUG,
      orderId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      variantId: "5a6b7c8d-9e01-44a4-9b18-f9a0b1c2d3e4",
      productTitle: "Ly sứ",
      variantTitle: null,
      sku: "LY-002",
      unitPrice: "50000.00",
      quantity: 2,
      // Already fully shipped: this line must not appear in the dialog at all.
      fulfilledQuantity: 2,
      totalDiscount: "0.00",
      createdAt: "2026-11-01T07:30:00.000Z",
    },
  ],
  refunds: [],
  fulfillments: [],
  ...overrides,
});

const setup = (
  props: {
    readonly orderOverride?: Partial<OrderDetail>;
    readonly onConfirm?: (draft: unknown) => void;
    readonly error?: string | null;
    readonly saving?: boolean;
  } = {},
) => {
  const onConfirm = props.onConfirm ?? vi.fn();

  render(
    <FulfillDialog
      order={order(props.orderOverride)}
      locations={LOCATIONS}
      open
      t={t}
      saving={props.saving ?? false}
      error={props.error ?? null}
      onClose={vi.fn()}
      onConfirm={onConfirm}
    />,
  );

  return { onConfirm };
};

const chooseLocation = async (name = "Kho HCM"): Promise<void> => {
  await userEvent.click(screen.getByTestId("fulfill-location"));
  await userEvent.click(await screen.findByRole("option", { name }));
};

const fillTracking = async (): Promise<void> => {
  await userEvent.type(screen.getByTestId("fulfill-carrier"), "GHN");
  await userEvent.type(screen.getByTestId("fulfill-tracking"), "GHN-9911");
};

describe("FulfillDialog", () => {
  it("offers only active warehouses", async () => {
    setup();

    await userEvent.click(screen.getByTestId("fulfill-location"));

    expect(
      await screen.findByRole("option", { name: "Kho HCM" }),
    ).toBeVisible();
    expect(
      screen.queryByRole("option", { name: "Kho đã đóng" }),
    ).not.toBeInTheDocument();
  });

  it("leaves out a line that is already fully shipped", () => {
    setup();

    expect(screen.queryByText("Ly sứ")).not.toBeInTheDocument();
    expect(screen.getByText("Áo thun Cotton")).toBeInTheDocument();
  });

  it("blocks review until warehouse, carrier, tracking and a quantity are set", async () => {
    setup();

    expect(screen.getByTestId("fulfill-next")).toBeDisabled();

    await chooseLocation();
    await fillTracking();

    expect(screen.getByTestId("fulfill-next")).toBeDisabled();

    await userEvent.click(screen.getByTestId("fulfill-all"));

    expect(screen.getByTestId("fulfill-next")).toBeEnabled();
  });

  it("refuses a quantity above what is left and says why", async () => {
    setup();

    await chooseLocation();
    await fillTracking();
    await userEvent.type(screen.getByTestId("fulfill-qty"), "9");

    expect(screen.getByTestId("fulfill-draft-error")).toHaveTextContent(
      "orders.fulfill.error_over_remaining",
    );
    expect(screen.getByTestId("fulfill-next")).toBeDisabled();
  });

  it("previews the impact before writing anything", async () => {
    setup();

    await chooseLocation();
    await fillTracking();
    await userEvent.click(screen.getByTestId("fulfill-all"));
    await userEvent.click(screen.getByTestId("fulfill-next"));

    expect(screen.getByTestId("fulfill-summary-location")).toHaveTextContent(
      "Kho HCM",
    );
    expect(screen.getByTestId("fulfill-summary-carrier")).toHaveTextContent(
      "GHN · GHN-9911",
    );
    expect(screen.getByTestId("fulfill-summary-pieces")).toHaveTextContent("3");
    // The only shippable line goes out in full, so the order ends fulfilled.
    expect(screen.getByTestId("fulfill-summary-status")).toHaveTextContent(
      "orders.fulfillment.fulfilled",
    );
    expect(screen.getByTestId("fulfill-summary-line")).toHaveTextContent("×3");
  });

  it("confirms with trimmed tracking and only the lines that ship", async () => {
    const { onConfirm } = setup();

    await chooseLocation();
    await userEvent.type(screen.getByTestId("fulfill-carrier"), "  GHN  ");
    await userEvent.type(screen.getByTestId("fulfill-tracking"), "  GHN-9911 ");
    await userEvent.type(screen.getByTestId("fulfill-qty"), "1");
    await userEvent.click(screen.getByTestId("fulfill-next"));
    await userEvent.click(screen.getByTestId("fulfill-confirm"));

    expect(onConfirm).toHaveBeenCalledWith({
      locationId: LOCATION_ID,
      trackingCompany: "GHN",
      trackingNumber: "GHN-9911",
      quantities: { [LINE_TSHIRT]: 1 },
    });
  });

  it("shows the server's refusal inside the dialog", () => {
    setup({ error: "orders.fulfill.error_insufficient" });

    expect(screen.getByTestId("fulfill-server-error")).toHaveTextContent(
      "orders.fulfill.error_insufficient",
    );
  });

  it("keeps the confirm button disabled while the write is in flight", () => {
    setup({ saving: true });

    expect(screen.getByTestId("fulfill-next")).toBeDisabled();
  });
});
