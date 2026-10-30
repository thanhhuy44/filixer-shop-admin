import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { RuleBuilder } from "../components/rule-builder";
import type { CollectionDraft } from "../editor-model";
import { makeRule } from "../editor-model";

const t = (key: string): string => key;

const draftWith = (
  rules: readonly ReturnType<typeof makeRule>[],
): CollectionDraft => ({
  title: "Áo thun",
  slug: "ao-thun",
  slugTouched: true,
  description: "",
  type: "smart",
  rulesMatchPolicy: "all",
  rules,
  productIds: [],
  productsTouched: false,
  isPublished: false,
  imageUrl: "",
});

const baseProps = {
  errors: {},
  t,
  onAddRule: vi.fn(),
  onRemoveRule: vi.fn(),
  onUpdateRule: vi.fn(),
  onPolicyChange: vi.fn(),
  previewCount: 12,
  previewPending: false,
  canPreview: true,
};

describe("RuleBuilder", () => {
  it("renders one row per rule with its current condition", () => {
    const first = makeRule("title");
    const second = { ...makeRule("price"), condition: "500000" };

    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([first, second])}
        errors={{}}
      />,
    );

    expect(screen.getByTestId(`rule-row-${first.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`rule-row-${second.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`rule-condition-${second.id}`)).toHaveValue(
      500000,
    );
    expect(screen.getByTestId(`rule-column-${second.id}`)).toHaveTextContent(
      "collections.column_price",
    );
  });

  it("adds a row through the injected handler", async () => {
    const onAddRule = vi.fn();

    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([makeRule()])}
        errors={{}}
        onAddRule={onAddRule}
      />,
    );

    await userEvent.click(screen.getByTestId("rule-add"));

    expect(onAddRule).toHaveBeenCalledTimes(1);
  });

  it("removes a row, but never the last one", async () => {
    const onRemoveRule = vi.fn();
    const only = makeRule();

    const { unmount } = render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([only])}
        errors={{}}
        onRemoveRule={onRemoveRule}
      />,
    );

    expect(screen.getByTestId(`rule-remove-${only.id}`)).toBeDisabled();
    unmount();

    const first = makeRule();
    const second = makeRule();
    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([first, second])}
        errors={{}}
        onRemoveRule={onRemoveRule}
      />,
    );

    await userEvent.click(screen.getByTestId(`rule-remove-${first.id}`));

    expect(onRemoveRule).toHaveBeenCalledWith(first.id);
  });

  it("reports the match policy", async () => {
    const onPolicyChange = vi.fn();

    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([makeRule()])}
        errors={{}}
        onPolicyChange={onPolicyChange}
      />,
    );

    await userEvent.click(screen.getByTestId("rule-policy-any"));

    expect(onPolicyChange).toHaveBeenCalledWith("any");
  });

  it("shows the live count when the rules are previewable", () => {
    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([makeRule()])}
        errors={{}}
      />,
    );

    expect(screen.getByTestId("rule-preview")).toHaveTextContent(
      "collections.preview_prefix 12 collections.preview_suffix",
    );
  });

  it("shows the pending copy while the count is in flight", () => {
    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([makeRule()])}
        errors={{}}
        previewPending
        previewCount={null}
      />,
    );

    expect(screen.getByTestId("rule-preview")).toHaveTextContent(
      "collections.preview_pending",
    );
  });

  it("asks for a valid condition instead of showing a stale count", () => {
    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([makeRule()])}
        errors={{}}
        canPreview={false}
        previewCount={null}
      />,
    );

    expect(screen.getByTestId("rule-preview")).toHaveTextContent(
      "collections.preview_blocked",
    );
  });

  it("renders the row-level error under its own row", () => {
    const rule = makeRule("price");

    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([rule])}
        errors={{ [rule.id]: "collections.error_condition_number" }}
        canPreview={false}
      />,
    );

    expect(
      screen.getByText("collections.error_condition_number"),
    ).toBeInTheDocument();
  });

  it("renders the collection-level rules error", () => {
    render(
      <RuleBuilder
        {...baseProps}
        draft={draftWith([])}
        errors={{ rules: "collections.error_rules_empty" }}
        canPreview={false}
      />,
    );

    expect(
      screen.getByText("collections.error_rules_empty"),
    ).toBeInTheDocument();
  });
});
