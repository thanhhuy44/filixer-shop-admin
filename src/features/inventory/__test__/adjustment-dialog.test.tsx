import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { InventoryLevelItem } from "@/orpc/schema/inventory";

import { AdjustmentDialog } from "../components/adjustment-dialog";

const t = (key: string): string => key;

const item: InventoryLevelItem = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  variantId: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  locationId: "3f1c2a4e-8b7d-4c1a-9f2e-5d6b7c8a9e10",
  productId: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
  productTitle: "Oversized Hoodie",
  imageUrl: null,
  variantLabel: "Đen / L",
  sku: "HOODIE-BLK-L",
  barcode: null,
  quantity: 15,
  committed: 0,
  available: 15,
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const setup = (onSave = vi.fn(), error: string | null = null) => {
  render(
    <AdjustmentDialog
      item={item}
      locationName="Quận 1"
      role="owner"
      t={t}
      error={error}
      onClose={() => {}}
      onSave={onSave}
    />,
  );

  return { onSave, amount: screen.getByTestId("adjustment-amount") };
};

describe("AdjustmentDialog", () => {
  it("previews the resulting quantity as a formula", async () => {
    const { amount } = setup();

    await userEvent.type(amount, "-3");

    expect(screen.getByTestId("adjustment-formula")).toHaveTextContent(
      "15 - 3 = 12",
    );
  });

  it("blocks a negative result and says why", async () => {
    const { amount, onSave } = setup();

    await userEvent.type(amount, "-20");

    expect(screen.getByTestId("adjustment-negative")).toHaveTextContent(
      "inventory.adjust_negative",
    );
    expect(screen.getByTestId("adjustment-save")).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("blocks a zero delta, which the procedure would reject anyway", async () => {
    const { amount } = setup();

    await userEvent.type(amount, "0");

    expect(screen.getByTestId("adjustment-no-change")).toBeInTheDocument();
    expect(screen.getByTestId("adjustment-save")).toBeDisabled();
  });

  it("saves the delta in delta mode", async () => {
    const { amount, onSave } = setup();

    await userEvent.type(amount, "-3");
    await userEvent.click(screen.getByTestId("adjustment-save"));

    expect(onSave).toHaveBeenCalledWith({
      delta: -3,
      reason: "received",
      note: undefined,
    });
  });

  it("converts an exact count into a delta", async () => {
    const { amount, onSave } = setup();

    await userEvent.click(screen.getByText("inventory.adjust_mode_exact"));
    await userEvent.type(amount, "12");
    await userEvent.click(screen.getByTestId("adjustment-save"));

    // 15 on hand, counted 12 -> the ledger records -3, not "set to 12".
    expect(onSave).toHaveBeenCalledWith({
      delta: -3,
      reason: "received",
      note: undefined,
    });
  });

  it("shows a refused save and stays open so the number can be fixed", async () => {
    const { amount } = setup(vi.fn(), "inventory.error_insufficient");

    await userEvent.type(amount, "-3");

    expect(screen.getByTestId("adjustment-error")).toHaveTextContent(
      "inventory.error_insufficient",
    );
    expect(screen.getByTestId("adjustment-dialog")).toBeInTheDocument();
  });

  it("renders nothing while no row is selected", () => {
    render(
      <AdjustmentDialog
        item={null}
        locationName=""
        role="owner"
        t={t}
        onClose={() => {}}
        onSave={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("adjustment-dialog")).not.toBeInTheDocument();
  });
});
