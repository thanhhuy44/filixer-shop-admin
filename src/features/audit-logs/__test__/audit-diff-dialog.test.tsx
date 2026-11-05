import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AuditLogItem } from "@/orpc/schema/audit";

import { AuditDiffDialog } from "../components/audit-diff-dialog";

const t = (key: string): string => key;

const item = (overrides: Partial<AuditLogItem> = {}): AuditLogItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  occurredAt: "2026-11-05T03:45:12.000Z",
  staffId: "1c2d3e4f-5061-4273-8495-a6b7c8d9e0f1",
  actorName: "Nguyễn Văn An",
  actorEmail: "an@example.com",
  action: "product.update",
  entityType: "product",
  entityId: "2d3e4f50-6172-4384-8596-b7c8d9e0f1a2",
  oldValues: { price: 250000, status: "active" },
  newValues: { price: 290000, status: "active" },
  ip: "113.161.45.12",
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  ...overrides,
});

const renderDialog = (overrides: Partial<AuditLogItem> = {}) =>
  render(
    <AuditDiffDialog
      open
      onOpenChange={vi.fn()}
      item={item(overrides)}
      locale="vi"
      t={t}
    />,
  );

describe("AuditDiffDialog", () => {
  it("shows what happened, to which entity, and by whom", () => {
    renderDialog();

    const dialog = screen.getByTestId("audit-diff-dialog");

    expect(within(dialog).getByText("audit.diff_title")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("audit.action.product_update");
    expect(dialog).toHaveTextContent("Nguyễn Văn An");

    const meta = screen.getByTestId("audit-diff-meta");
    expect(meta).toHaveTextContent("audit.entity.product");
    expect(meta).toHaveTextContent("2d3e4f50-6172-4384-8596-b7c8d9e0f1a2");
    expect(meta).toHaveTextContent("113.161.45.12 • Chrome/macOS");
  });

  it("puts the old and new values side by side", () => {
    renderDialog();

    expect(screen.getByTestId("audit-diff-before")).toHaveTextContent(
      "- price: 250000",
    );
    expect(screen.getByTestId("audit-diff-after")).toHaveTextContent(
      "+ price: 290000",
    );

    // Unchanged keys still appear on both sides, so the reader can see that the
    // action did not touch them.
    expect(screen.getByTestId("audit-diff-before")).toHaveTextContent(
      "status: active",
    );
  });

  it("says a create had nothing before it, and a delete leaves nothing after", () => {
    const { rerender } = renderDialog({ oldValues: null });

    expect(screen.getByTestId("audit-diff-before")).toHaveTextContent(
      "audit.diff_no_before",
    );

    rerender(
      <AuditDiffDialog
        open
        onOpenChange={vi.fn()}
        item={item({ newValues: null })}
        locale="vi"
        t={t}
      />,
    );

    expect(screen.getByTestId("audit-diff-after")).toHaveTextContent(
      "audit.diff_no_after",
    );
  });

  it("renders a null value as a dash, never as the word null", () => {
    renderDialog({ oldValues: { note: null }, newValues: { note: "x" } });

    expect(screen.getByTestId("audit-diff-before")).toHaveTextContent(
      "- note: —",
    );
    expect(screen.getByTestId("audit-diff-before")).not.toHaveTextContent(
      "null",
    );
  });

  it("is read-only: no input, no textarea, no submit", () => {
    renderDialog();

    const dialog = screen.getByTestId("audit-diff-dialog");

    expect(dialog.querySelectorAll("input, textarea, select")).toHaveLength(0);
    expect(dialog).toHaveTextContent("audit.diff_immutable_note");
  });

  it("closes from its own button", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();

    render(
      <AuditDiffDialog
        open
        onOpenChange={onOpenChange}
        item={item()}
        locale="vi"
        t={t}
      />,
    );

    await user.click(screen.getByTestId("audit-diff-close"));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
