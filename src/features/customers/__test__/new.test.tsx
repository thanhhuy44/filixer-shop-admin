import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomerNewPage } from "../new";
import type { CustomerDraft, CustomerDraftErrors } from "../new-model";
import { emptyCustomerDraft } from "../new-model";

const t = (key: string): string => key;

const renderPage = (
  overrides: {
    draft?: Partial<CustomerDraft>;
    errors?: CustomerDraftErrors;
    dirty?: boolean;
  } = {},
) => {
  const onChange = vi.fn();
  const onAddressChange = vi.fn();
  const onSubmit = vi.fn();
  const onCancel = vi.fn();

  render(
    <CustomerNewPage
      draft={{ ...emptyCustomerDraft(), ...overrides.draft }}
      errors={overrides.errors ?? {}}
      dirty={overrides.dirty ?? false}
      t={t}
      onChange={onChange}
      onAddressChange={onAddressChange}
      onSubmit={onSubmit}
      onCancel={onCancel}
    />,
  );

  return { onChange, onAddressChange, onSubmit, onCancel };
};

describe("CustomerNewPage", () => {
  it("keeps the sticky footer hidden until the form is dirty", () => {
    renderPage();

    expect(screen.queryByTestId("customer-new-footer")).not.toBeInTheDocument();
  });

  it("shows the footer and saves once the form changed", async () => {
    const { onSubmit } = renderPage({ dirty: true });

    expect(screen.getByTestId("customer-new-footer")).toBeInTheDocument();
    await userEvent.click(screen.getByTestId("customer-save"));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("reports every field change to the route", async () => {
    const { onChange } = renderPage();

    await userEvent.type(screen.getByTestId("customer-first-name"), "An");
    await userEvent.type(screen.getByTestId("customer-email"), "a@b.co");

    expect(onChange).toHaveBeenCalledWith({ firstName: "A" });
    expect(onChange).toHaveBeenCalledWith({ email: "a" });
  });

  it("keeps the address card off until it is switched on", async () => {
    const { onChange } = renderPage();

    expect(screen.getByTestId("customer-address-off")).toBeInTheDocument();
    expect(
      screen.queryByTestId("customer-address-line1"),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId("customer-address-toggle"));

    expect(onChange).toHaveBeenCalledWith({ withAddress: true });
  });

  it("renders the address fields and their errors once enabled", () => {
    renderPage({
      draft: { withAddress: true },
      errors: {
        addressLine1: "customers.error_address_line1",
        addressCity: "customers.error_address_city",
      },
    });

    expect(screen.getByTestId("customer-address-line1")).toBeInTheDocument();
    expect(
      screen.getByTestId("customer-address-line1-error"),
    ).toHaveTextContent("customers.error_address_line1");
    expect(screen.getByTestId("customer-address-city-error")).toHaveTextContent(
      "customers.error_address_city",
    );
  });

  it("turns Enter in the tag box into a tag instead of a submit", async () => {
    const { onChange, onSubmit } = renderPage({ dirty: true });

    await userEvent.type(
      screen.getByTestId("customer-tag-input"),
      "VIP{Enter}",
    );

    expect(onChange).toHaveBeenCalledWith({ tags: ["VIP"] });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a tag as removable once the draft carries it", async () => {
    const { onChange } = renderPage({
      draft: { firstName: "An", tags: ["VIP"] },
      dirty: true,
    });

    await userEvent.click(screen.getByLabelText("customers.tags_remove: VIP"));

    expect(onChange).toHaveBeenCalledWith({ tags: [] });
  });

  it("renders the contact and email errors the route computed", () => {
    renderPage({
      errors: {
        contact: "customers.error_need_contact",
        email: "customers.error_email",
      },
    });

    expect(screen.getByTestId("customer-contact-error")).toHaveTextContent(
      "customers.error_need_contact",
    );
    expect(screen.getByTestId("customer-email-error")).toHaveTextContent(
      "customers.error_email",
    );
  });
});
