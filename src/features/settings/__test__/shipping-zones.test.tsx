import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type {
  ShippingRateOutput,
  ShippingZoneOutput,
} from "@/orpc/schema/shipping";

import { ShippingZones } from "../components/shipping-zones";

const t = (key: string): string => key;

const ZONE: ShippingZoneOutput = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  name: "Nội địa Việt Nam",
  countries: ["VN"],
  ratesCount: 2,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const FLAT: ShippingRateOutput = {
  id: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
  zoneId: ZONE.id,
  name: "Đồng giá toàn quốc",
  type: "flat",
  price: 30000,
  minValue: null,
  maxValue: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const TIER: ShippingRateOutput = {
  ...FLAT,
  id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
  name: "Đơn 500k–1tr",
  type: "price_based",
  price: 20000,
  minValue: 500000,
  maxValue: 1000000,
};

const setup = (rates: readonly ShippingRateOutput[] = [FLAT, TIER]) => {
  const onSaveRate = vi.fn();
  const onDeleteRate = vi.fn();
  const onCreateZone = vi.fn();

  render(
    <ShippingZones
      zones={[ZONE]}
      rates={rates}
      locale="vi"
      t={t}
      onCreateZone={onCreateZone}
      onSaveRate={onSaveRate}
      onDeleteRate={onDeleteRate}
    />,
  );

  return { onSaveRate, onDeleteRate, onCreateZone };
};

describe("ShippingZones", () => {
  it("renders the zone with its rates and a flat rate without thresholds", () => {
    setup();

    expect(screen.getByText("Nội địa Việt Nam")).toBeInTheDocument();
    expect(screen.getByText("Đồng giá toàn quốc")).toBeInTheDocument();
    expect(screen.getByText("30.000 ₫")).toBeInTheDocument();
    expect(screen.getByText("500000 – 1000000")).toBeInTheDocument();

    const flatRow = screen.getByTestId(`rate-row-${FLAT.id}`);
    expect(within(flatRow).getByText("—")).toBeInTheDocument();
  });

  it("opens the row in place with the current values", async () => {
    setup();

    await userEvent.click(screen.getByTestId(`rate-edit-${FLAT.id}`));

    expect(screen.getByTestId("rate-edit-row")).toBeInTheDocument();
    expect(screen.getByTestId("rate-name-input")).toHaveValue(
      "Đồng giá toàn quốc",
    );
    expect(screen.getByTestId("rate-price-input")).toHaveValue(30000);
  });

  it("hides the threshold inputs for a flat rate", async () => {
    setup();

    await userEvent.click(screen.getByTestId(`rate-edit-${FLAT.id}`));

    expect(screen.queryByTestId("rate-min-input")).not.toBeInTheDocument();
  });

  it("saves an edited fee and sends numbers, not the input strings", async () => {
    const { onSaveRate } = setup();

    await userEvent.click(screen.getByTestId(`rate-edit-${TIER.id}`));
    const price = screen.getByTestId("rate-price-input");
    await userEvent.clear(price);
    await userEvent.type(price, "25000");
    await userEvent.click(screen.getByTestId("rate-save"));

    expect(onSaveRate).toHaveBeenCalledWith(ZONE.id, TIER.id, {
      name: "Đơn 500k–1tr",
      type: "price_based",
      price: "25000",
      minValue: "500000",
      maxValue: "1000000",
    });
  });

  it("blocks a save when the tier is inverted", async () => {
    setup();

    await userEvent.click(screen.getByTestId(`rate-edit-${TIER.id}`));
    const max = screen.getByTestId("rate-max-input");
    await userEvent.clear(max);
    await userEvent.type(max, "100");

    expect(
      screen.getByText("settings.rate_error_threshold_order"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("rate-save")).toBeDisabled();
  });

  it("adds a blank row and refuses it until it is valid", async () => {
    const { onSaveRate } = setup();

    await userEvent.click(screen.getByTestId(`rate-add-${ZONE.id}`));

    expect(screen.getByTestId("rate-edit-row")).toBeInTheDocument();
    expect(screen.getByTestId("rate-save")).toBeDisabled();

    await userEvent.type(screen.getByTestId("rate-name-input"), "Mới");
    await userEvent.type(screen.getByTestId("rate-price-input"), "15000");

    expect(screen.getByTestId("rate-save")).toBeEnabled();
    expect(onSaveRate).not.toHaveBeenCalled();
  });

  it("asks before deleting a rate", async () => {
    const { onDeleteRate } = setup();

    await userEvent.click(screen.getByTestId(`rate-delete-${FLAT.id}`));

    expect(onDeleteRate).toHaveBeenCalledWith(FLAT.id);
  });

  it("requires a name and a two-letter country before creating a zone", async () => {
    const { onCreateZone } = setup();

    expect(screen.getByTestId("zone-create")).toBeDisabled();

    await userEvent.type(screen.getByTestId("zone-name"), "Miền Nam");
    await userEvent.type(screen.getByTestId("zone-countries"), "VN");
    await userEvent.click(screen.getByTestId("zone-create"));

    expect(onCreateZone).toHaveBeenCalledWith({
      name: "Miền Nam",
      countries: ["VN"],
    });
  });
});
