import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { CustomerDetail } from "@/orpc/schema/customer";

import type { AddressDraft } from "../components/address-dialog";
import { CustomerDetailPage } from "../detail";

const t = (key: string): string => key;

const detail: CustomerDetail = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  firstName: "Nguyễn Văn",
  lastName: "An",
  email: "an@example.com",
  phone: "0901234567",
  tags: ["VIP"],
  totalOrders: 0,
  totalSpent: "0.00",
  defaultAddress: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  addresses: [
    {
      id: "1c2d3e4f-5a60-4271-8394-b5c6d7e8f9a0",
      customerId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      firstName: null,
      lastName: null,
      company: null,
      addressLine1: "12 Lê Lợi",
      addressLine2: null,
      city: "HCM",
      province: null,
      country: "VN",
      postalCode: null,
      phone: null,
      isDefault: true,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    },
  ],
  notes: [
    {
      id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
      customerId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      staffId: null,
      staffName: "Trần Bình",
      body: "Khách quen, giao ngoài giờ.",
      createdAt: "2026-11-01T02:00:00.000Z",
    },
  ],
};

const renderPage = (
  overrides: Partial<CustomerDetail> = {},
  onAddAddress: (draft: AddressDraft) => Promise<unknown> = () =>
    Promise.resolve(),
) =>
  render(
    <CustomerDetailPage
      customer={{ ...detail, ...overrides }}
      locale="vi"
      t={t}
      onAddNote={vi.fn()}
      onAddAddress={onAddAddress}
    />,
  );

describe("CustomerDetailPage", () => {
  it("renders the profile, the address book and the notes from one payload", () => {
    renderPage();

    expect(screen.getByTestId("customer-detail")).toBeInTheDocument();
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.getByText(/an@example.com/)).toBeInTheDocument();
    expect(screen.getByText("12 Lê Lợi, HCM")).toBeInTheDocument();
    expect(screen.getByText("customers.address_default")).toBeInTheDocument();
    expect(screen.getByTestId("note-item")).toBeInTheDocument();
    expect(screen.getByText("Trần Bình")).toBeInTheDocument();
    expect(screen.getByText("Khách quen, giao ngoài giờ.")).toBeInTheDocument();
  });

  it("shows the MVP lifecycle numbers instead of hiding them", () => {
    renderPage();

    expect(screen.getAllByText("0").length).toBeGreaterThan(0);
    expect(screen.getByText("0 ₫")).toBeInTheDocument();
  });

  it("explains an empty address book and an empty timeline", () => {
    renderPage({ addresses: [], notes: [] });

    expect(screen.getByTestId("addresses-empty")).toBeInTheDocument();
    expect(screen.getByTestId("note-empty")).toBeInTheDocument();
  });

  it("falls back to an unnamed label when the customer has no name", () => {
    renderPage({ firstName: null, lastName: null });

    expect(screen.getByText("customers.unnamed")).toBeInTheDocument();
  });

  it("closes the address dialog after one save, so it cannot be saved twice", async () => {
    const onAddAddress = vi.fn(() => Promise.resolve());

    renderPage({}, onAddAddress);

    await userEvent.click(screen.getByTestId("address-open"));
    await userEvent.type(screen.getByTestId("address-line1"), "12 Lê Lợi");
    await userEvent.type(screen.getByTestId("address-city"), "HCM");
    await userEvent.click(screen.getByTestId("address-save"));

    await waitFor(() => {
      expect(screen.queryByTestId("address-dialog")).not.toBeInTheDocument();
    });
    expect(onAddAddress).toHaveBeenCalledTimes(1);

    // Reopening starts empty: the address just saved is not offered again.
    await userEvent.click(screen.getByTestId("address-open"));
    expect(screen.getByTestId("address-line1")).toHaveValue("");
    expect(screen.getByTestId("address-city")).toHaveValue("");
  });

  it("keeps the dialog open when the save is refused", async () => {
    const onAddAddress = vi.fn(() => Promise.reject(new Error("refused")));

    renderPage({}, onAddAddress);

    await userEvent.click(screen.getByTestId("address-open"));
    await userEvent.type(screen.getByTestId("address-line1"), "12 Lê Lợi");
    await userEvent.type(screen.getByTestId("address-city"), "HCM");
    await userEvent.click(screen.getByTestId("address-save"));

    await waitFor(() => {
      expect(onAddAddress).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("address-dialog")).toBeInTheDocument();
  });

  it("renders the refusal instead of failing silently", async () => {
    render(
      <CustomerDetailPage
        customer={detail}
        locale="vi"
        addressError="customers.error_forbidden"
        t={t}
        onAddNote={vi.fn()}
        onAddAddress={() => Promise.resolve()}
      />,
    );

    await userEvent.click(screen.getByTestId("address-open"));

    expect(screen.getByTestId("address-error")).toHaveTextContent(
      "customers.error_forbidden",
    );
  });
});
