import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { CustomerItem } from "@/orpc/schema/customer";

import { CustomerList } from "../list";

const t = (key: string): string => key;

const customer = (overrides: Partial<CustomerItem> = {}): CustomerItem => ({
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
  ...overrides,
});

describe("CustomerList", () => {
  it("renders one row per customer with the monospace contact columns", () => {
    render(<CustomerList customers={[customer()]} locale="vi" t={t} />);

    expect(screen.getAllByTestId("customer-row")).toHaveLength(1);
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.getByText("an@example.com")).toBeInTheDocument();
    expect(screen.getByText("0901234567")).toBeInTheDocument();
    expect(screen.getByText("NA")).toBeInTheDocument();
  });

  it("shows the MVP zeros rather than hiding the columns", () => {
    render(<CustomerList customers={[customer()]} locale="vi" t={t} />);

    // Orders and Spent are the contract's real values in the MVP (orders land in
    // Phase 7); the screen shows them with the currency column wired.
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.getByText("0 ₫")).toBeInTheDocument();
  });

  it("falls back to the unnamed label and dashes", () => {
    render(
      <CustomerList
        customers={[
          customer({
            firstName: null,
            lastName: null,
            email: null,
            phone: null,
          }),
        ]}
        locale="vi"
        t={t}
      />,
    );

    expect(screen.getByText("customers.unnamed")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(3);
  });

  it("shows two tags plus a count for the rest", () => {
    render(
      <CustomerList
        customers={[customer({ tags: ["VIP", "Sỉ", "Thân thiết"] })]}
        locale="vi"
        t={t}
      />,
    );

    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.getByText("Sỉ")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
    expect(screen.queryByText("Thân thiết")).not.toBeInTheDocument();
  });

  it("offers to clear filters only when a filter produced no rows", () => {
    const onClearFilters = vi.fn();

    render(
      <CustomerList
        customers={[]}
        locale="vi"
        hasFilters
        t={t}
        onClearFilters={onClearFilters}
      />,
    );

    screen.getByText("customers.clear_filters").click();
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("shows the setup empty state when nothing is filtered", () => {
    render(<CustomerList customers={[]} locale="vi" t={t} />);

    expect(screen.getByText("customers.empty_title")).toBeInTheDocument();
  });

  it("offers the three row actions from the menu", async () => {
    const onView = vi.fn();
    const onAddAddress = vi.fn();
    const onAddNote = vi.fn();
    const row = customer();

    render(
      <CustomerList
        customers={[row]}
        locale="vi"
        t={t}
        onView={onView}
        onAddAddress={onAddAddress}
        onAddNote={onAddNote}
      />,
    );

    await userEvent.click(screen.getByLabelText("customers.actions_for"));
    // Base UI 1.9.0 `Menu.Item` fires `onClick`, not `onSelect` — verified
    // against `node_modules/@base-ui/react/menu/item/MenuItem.d.ts`.
    await userEvent.click(
      await screen.findByText("customers.action_add_address"),
    );

    expect(onAddAddress).toHaveBeenCalledWith(row);
    expect(onView).not.toHaveBeenCalled();
  });

  it("shows skeletons while loading instead of an empty state", () => {
    render(<CustomerList customers={[]} locale="vi" loading t={t} />);

    expect(screen.getByTestId("customers-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("customers-empty")).not.toBeInTheDocument();
  });
});
