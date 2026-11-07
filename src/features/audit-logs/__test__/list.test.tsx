import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AuditLogItem } from "@/orpc/schema/audit";

import { AuditLogList } from "../list";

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
  oldValues: { price: 250000 },
  newValues: { price: 290000 },
  ip: "113.161.45.12",
  userAgent:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  ...overrides,
});

describe("AuditLogList", () => {
  it("renders the ledger row: time, actor, action, entity, change and client", () => {
    render(
      <AuditLogList items={[item()]} locale="vi" t={t} onInspect={vi.fn()} />,
    );

    expect(screen.getAllByTestId("audit-row")).toHaveLength(1);
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.getByText("an@example.com")).toBeInTheDocument();
    expect(screen.getByTestId("audit-actor-avatar")).toHaveTextContent("NA");
    expect(screen.getByTestId("audit-action")).toHaveTextContent(
      "audit.action.product_update",
    );
    expect(screen.getByTestId("audit-entity-id")).toHaveTextContent("2d3e4f50");
    expect(screen.getByTestId("audit-change")).toHaveTextContent(
      "price: 250000 → 290000",
    );
    expect(
      screen.getByText("113.161.45.12 • Chrome/macOS"),
    ).toBeInTheDocument();
  });

  it("shows a dash when the row carries no diff", () => {
    render(
      <AuditLogList
        items={[item({ oldValues: null, newValues: null })]}
        locale="vi"
        t={t}
        onInspect={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("audit-change")).toBeNull();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("opens the inspector for the row it was given", async () => {
    const user = userEvent.setup();
    const onInspect = vi.fn();
    const row = item();

    render(
      <AuditLogList items={[row]} locale="vi" t={t} onInspect={onInspect} />,
    );

    await user.click(screen.getByTestId("audit-inspect"));

    expect(onInspect).toHaveBeenCalledWith(row);
  });

  it("offers no edit, delete or purge control anywhere on the ledger", () => {
    // Append-only is a database fact (a trigger rejects UPDATE and DELETE). A
    // control here would promise something the ledger cannot do.
    render(
      <AuditLogList
        items={[item(), item({ id: "3e4f5061-7283-4495-86a7-c8d9e0f1a2b3" })]}
        locale="vi"
        t={t}
        onInspect={vi.fn()}
      />,
    );

    const buttons = screen.getAllByRole("button");

    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button.getAttribute("aria-label")).toBe("audit.inspect");
    }
  });

  it("tells an empty ledger apart from an empty filter result", async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();

    const { rerender } = render(
      <AuditLogList items={[]} locale="vi" t={t} onInspect={vi.fn()} />,
    );

    expect(screen.getByTestId("audit-empty")).toBeInTheDocument();
    expect(screen.getByText("audit.empty_title")).toBeInTheDocument();
    expect(screen.queryByTestId("audit-empty-clear")).toBeNull();

    rerender(
      <AuditLogList
        items={[]}
        locale="vi"
        t={t}
        hasFilters
        onInspect={vi.fn()}
        onClearFilters={onClearFilters}
      />,
    );

    expect(screen.getByText("audit.empty_filtered_title")).toBeInTheDocument();

    await user.click(screen.getByTestId("audit-empty-clear"));

    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("renders placeholders, not an empty state, while loading", () => {
    render(
      <AuditLogList items={[]} locale="vi" t={t} loading onInspect={vi.fn()} />,
    );

    expect(screen.getByTestId("audit-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("audit-empty")).toBeNull();
    expect(screen.queryByTestId("audit-row")).toBeNull();
  });

  it("renders an action the model does not know instead of hiding the row", () => {
    render(
      <AuditLogList
        items={[
          item({ action: "staff.change_role", entityType: "staff_member" }),
        ]}
        locale="vi"
        t={t}
        onInspect={vi.fn()}
      />,
    );

    expect(screen.getAllByTestId("audit-row")).toHaveLength(1);
    expect(screen.getByTestId("audit-action")).toHaveTextContent(
      "audit.action.staff_change_role",
    );
  });
});
