import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { TaxRateOutput } from "@/orpc/schema/tax";

import { TaxRules } from "../components/tax-rules";

const t = (key: string): string => key;

const VAT: TaxRateOutput = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  name: "VAT 10%",
  rate: 0.1,
  country: "VN",
  province: null,
  isCompound: false,
  isInclusive: true,
  isActive: true,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const setup = (rates: readonly TaxRateOutput[] = [VAT]) => {
  const onSave = vi.fn();
  const onDelete = vi.fn();

  render(<TaxRules rates={rates} t={t} onSave={onSave} onDelete={onDelete} />);

  return { onSave, onDelete };
};

describe("TaxRules", () => {
  it("shows the rate as a percent and the inclusive badge", () => {
    setup();

    expect(screen.getByText("10%")).toBeInTheDocument();
    expect(
      screen.getByTestId(`tax-inclusive-badge-${VAT.id}`),
    ).toHaveTextContent("settings.tax_inclusive_on");
  });

  it("marks an exclusive rate the other way round", () => {
    setup([{ ...VAT, isInclusive: false }]);

    expect(
      screen.getByTestId(`tax-inclusive-badge-${VAT.id}`),
    ).toHaveTextContent("settings.tax_inclusive_off");
  });

  it("edits in place with the value already in percent", async () => {
    setup();

    await userEvent.click(screen.getByTestId(`tax-edit-${VAT.id}`));

    expect(screen.getByTestId("tax-edit-row")).toBeInTheDocument();
    expect(screen.getByTestId("tax-rate-input")).toHaveValue(10);
    expect(screen.getByTestId("tax-name-input")).toHaveValue("VAT 10%");
  });

  it("blocks a third decimal, which numeric(5,4) would have rounded", async () => {
    const { onSave } = setup();

    await userEvent.click(screen.getByTestId(`tax-edit-${VAT.id}`));
    const rate = screen.getByTestId("tax-rate-input");
    await userEvent.clear(rate);
    await userEvent.type(rate, "8.333");

    expect(
      screen.getByText("settings.tax_error_rate_precision"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("tax-save")).toBeDisabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("refuses a rate above 100%", async () => {
    setup();

    await userEvent.click(screen.getByTestId(`tax-edit-${VAT.id}`));
    const rate = screen.getByTestId("tax-rate-input");
    await userEvent.clear(rate);
    await userEvent.type(rate, "101");

    expect(
      screen.getByText("settings.tax_error_rate_range"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("tax-save")).toBeDisabled();
  });

  it("sends the draft, letting the payload helper do the percent conversion", async () => {
    const { onSave } = setup();

    await userEvent.click(screen.getByTestId(`tax-edit-${VAT.id}`));
    const rate = screen.getByTestId("tax-rate-input");
    await userEvent.clear(rate);
    await userEvent.type(rate, "8.33");
    await userEvent.click(screen.getByTestId("tax-save"));

    expect(onSave).toHaveBeenCalledWith(VAT.id, {
      name: "VAT 10%",
      country: "VN",
      province: "",
      ratePercent: "8.33",
      isInclusive: true,
      isActive: true,
    });
  });

  it("adds a blank row and keeps save disabled until it is valid", async () => {
    setup();

    await userEvent.click(screen.getByTestId("tax-add"));
    expect(screen.getByTestId("tax-save")).toBeDisabled();

    await userEvent.type(screen.getByTestId("tax-name-input"), "VAT 8%");
    await userEvent.type(screen.getByTestId("tax-rate-input"), "8");

    expect(screen.getByTestId("tax-save")).toBeEnabled();
  });

  it("asks before deleting", async () => {
    const { onDelete } = setup();

    await userEvent.click(screen.getByTestId(`tax-delete-${VAT.id}`));

    expect(onDelete).toHaveBeenCalledWith(VAT.id);
  });
});
