import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import { TransferDialog } from "../components/transfer-dialog";

const t = (key: string): string => key;

const source = "3f1c2a4e-8b7d-4c1a-9f2e-5d6b7c8a9e10";
const destination = "7c9d1e2f-3a4b-4c5d-8e9f-0a1b2c3d4e5f";

const item: InventoryLevelItem = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  variantId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  locationId: source,
  productId: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
  productTitle: "Oversized Hoodie",
  imageUrl: null,
  variantLabel: null,
  sku: "HOODIE-BLK-L",
  barcode: null,
  quantity: 9,
  committed: 0,
  available: 9,
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const locations = [
  { id: source, name: "Quận 1" },
  { id: destination, name: "Miền Bắc" },
];

const setup = (onSave = vi.fn()) => {
  render(
    <TransferDialog
      item={item}
      locations={locations}
      t={t}
      onClose={() => {}}
      onSave={onSave}
    />,
  );

  return { onSave, quantity: screen.getByTestId("transfer-quantity") };
};

describe("TransferDialog", () => {
  it("shows the available stock it validates against", () => {
    setup();

    expect(
      screen.getByText(/inventory.transfer_available: 9/),
    ).toBeInTheDocument();
  });

  it("keeps save disabled until a destination and a quantity are set", async () => {
    const { quantity } = setup();

    expect(screen.getByTestId("transfer-save")).toBeDisabled();

    await userEvent.type(quantity, "2");
    expect(screen.getByTestId("transfer-save")).toBeDisabled();
  });

  it("refuses to move more than the available stock", async () => {
    const { quantity, onSave } = setup();

    await userEvent.type(quantity, "10");

    expect(screen.getByTestId("transfer-too-many")).toHaveTextContent(
      "inventory.transfer_insufficient",
    );
    expect(screen.getByTestId("transfer-save")).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
