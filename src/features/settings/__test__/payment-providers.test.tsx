import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { PaymentMethodOutput } from "@/orpc/schema/payment";

import { PaymentProviders } from "../components/payment-providers";

const t = (key: string): string => key;

const METHODS: readonly PaymentMethodOutput[] = [
  {
    id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
    provider: "cod",
    title: "Thanh toán khi nhận hàng",
    description: null,
    isEnabled: true,
    settingsJson: {},
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
    provider: "bank_transfer",
    title: "Chuyển khoản",
    description: "Ghi mã đơn vào nội dung",
    isEnabled: false,
    settingsJson: {
      bankName: "Vietcombank",
      accountNumber: "0123456789",
      accountName: "nguyen van an",
    },
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
    provider: "vnpay",
    title: "VNPay",
    description: null,
    isEnabled: false,
    settingsJson: { tmnCode: "FILIXER01", isSandbox: true },
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
];

const setup = () => {
  const onUpdate = vi.fn();

  render(<PaymentProviders methods={METHODS} t={t} onUpdate={onUpdate} />);

  return { onUpdate };
};

describe("PaymentProviders", () => {
  it("renders one card per provider", () => {
    setup();

    expect(screen.getByTestId("payment-card-cod")).toBeInTheDocument();
    expect(
      screen.getByTestId("payment-card-bank_transfer"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("payment-card-vnpay")).toBeInTheDocument();
  });

  it("toggles a provider on its own", async () => {
    const { onUpdate } = setup();

    await userEvent.click(screen.getByTestId("payment-enabled-bank_transfer"));

    expect(onUpdate).toHaveBeenCalledWith("bank_transfer", { isEnabled: true });
  });

  it("offers no field for the hash secret", () => {
    setup();

    // The secret lives in the server environment; `updateMethod` strips any
    // value containing it, so the UI must not invite one.
    expect(screen.queryByLabelText(/secret/i)).not.toBeInTheDocument();
    expect(
      screen.getByText("settings.payment_secret_note"),
    ).toBeInTheDocument();
  });

  it("prints the IPN path the route actually serves", () => {
    setup();

    expect(screen.getByTestId("payment-ipn-path")).toHaveTextContent(
      "/api/payments/vnpay/ipn",
    );
  });

  it("upper-cases the account holder and keeps the rest of the public config", async () => {
    const { onUpdate } = setup();

    await userEvent.click(screen.getByTestId("payment-save-bank_transfer"));

    expect(onUpdate).toHaveBeenCalledWith("bank_transfer", {
      title: "Chuyển khoản",
      description: "Ghi mã đơn vào nội dung",
      settingsJson: {
        bankName: "Vietcombank",
        accountNumber: "0123456789",
        accountName: "NGUYEN VAN AN",
      },
    });
  });

  it("sends the sandbox flag with the terminal code", async () => {
    const { onUpdate } = setup();

    await userEvent.click(screen.getByTestId("payment-save-vnpay"));

    expect(onUpdate).toHaveBeenCalledWith("vnpay", {
      title: "VNPay",
      description: null,
      settingsJson: { tmnCode: "FILIXER01", isSandbox: true },
    });
  });
});
