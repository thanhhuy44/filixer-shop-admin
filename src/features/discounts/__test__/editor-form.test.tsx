import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DiscountEditorForm } from "../editor-form";
import { emptyDiscountDraft } from "../editor-model";

const t = (key: string): string => key;

const renderForm = (
  overrides: Partial<Parameters<typeof DiscountEditorForm>[0]> = {},
) => {
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  const onGenerateCode = vi.fn();

  render(
    <DiscountEditorForm
      mode="create"
      draft={emptyDiscountDraft(new Date("2026-11-01T00:00:00.000Z"))}
      errors={{}}
      dirty={false}
      status="active"
      locale="vi"
      t={t}
      onChange={onChange}
      onGenerateCode={onGenerateCode}
      onSubmit={onSubmit}
      onCancel={vi.fn()}
      {...overrides}
    />,
  );

  return { onChange, onSubmit, onGenerateCode };
};

describe("DiscountEditorForm", () => {
  it("renders the four cards and the live summary", () => {
    renderForm();

    expect(screen.getByTestId("discount-editor")).toBeInTheDocument();
    expect(screen.getByTestId("discount-title")).toBeInTheDocument();
    expect(screen.getByTestId("discount-code-input")).toBeInTheDocument();
    expect(screen.getByTestId("discount-summary")).toBeInTheDocument();
    expect(screen.getByTestId("discount-editor-status")).toHaveTextContent(
      "discounts.status.active",
    );
  });

  it("keeps the sticky footer hidden until the draft is dirty", async () => {
    const { onSubmit } = renderForm();

    expect(
      screen.queryByTestId("discount-editor-footer"),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByTestId("discount-generate-code"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the footer and saves once the draft is dirty", async () => {
    const { onSubmit } = renderForm({ dirty: true });

    await userEvent.click(screen.getByTestId("discount-save"));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("asks for a code and hides the value field for free shipping", () => {
    renderForm({
      onGenerateCode: vi.fn(),
      draft: {
        ...emptyDiscountDraft(new Date("2026-11-01T00:00:00.000Z")),
        type: "free_shipping",
      },
    });

    expect(screen.getByTestId("discount-generate-code")).toBeInTheDocument();
    expect(screen.queryByTestId("discount-value")).not.toBeInTheDocument();
  });

  it("disables the scoped options until the picker exists", () => {
    renderForm();

    // Base UI renders a `span` with `aria-disabled`, not a native `disabled`
    // attribute, so the assertion is on the ARIA state.
    expect(
      screen.getByTestId("discount-scope-all_products"),
    ).not.toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByTestId("discount-scope-specific_collections"),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      screen.getByTestId("discount-scope-specific_products"),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("renders the field errors it is given", () => {
    renderForm({
      errors: {
        title: "discounts.error_title_required",
        endDate: "discounts.error_end_after_start",
      },
      draft: {
        ...emptyDiscountDraft(new Date("2026-11-01T00:00:00.000Z")),
        hasEndDate: true,
      },
    });

    expect(screen.getByTestId("discount-title-error")).toHaveTextContent(
      "discounts.error_title_required",
    );
    expect(screen.getByTestId("discount-end-error")).toHaveTextContent(
      "discounts.error_end_after_start",
    );
  });
});
