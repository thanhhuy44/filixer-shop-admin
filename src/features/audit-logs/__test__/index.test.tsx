import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AuditLogItem } from "@/orpc/schema/audit";

import { AuditLogsPage } from "..";
import { AUDIT_SEARCH_DEFAULTS } from "../schema";
import type { AuditSearch } from "../schema";

const t = (key: string): string => key;

const item = (overrides: Partial<AuditLogItem> = {}): AuditLogItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  occurredAt: "2026-11-05T03:45:12.000Z",
  staffId: "1c2d3e4f-5061-4273-8495-a6b7c8d9e0f1",
  actorName: "Nguyễn Văn An",
  actorEmail: "an@example.com",
  action: "order.refund",
  entityType: "order",
  entityId: "2d3e4f50-6172-4384-8596-a6b7c8d9e0f1",
  oldValues: { financial_status: "paid" },
  newValues: { financial_status: "refunded" },
  ip: "113.161.45.12",
  userAgent: null,
  ...overrides,
});

const search = (overrides: Partial<AuditSearch> = {}): AuditSearch => ({
  ...AUDIT_SEARCH_DEFAULTS,
  ...overrides,
});

const baseProps = {
  locale: "vi",
  t,
  onRetry: vi.fn(),
  onSearchChange: vi.fn(),
  onActionChange: vi.fn(),
  onEntityTypeChange: vi.fn(),
  onDateChange: vi.fn(),
  onPageSizeChange: vi.fn(),
  onPageChange: vi.fn(),
  onClearFilters: vi.fn(),
};

describe("AuditLogsPage", () => {
  it("renders the header, the immutable badge, the filters and the table", () => {
    render(
      <AuditLogsPage
        {...baseProps}
        search={search()}
        items={[item()]}
        total={1}
        page={1}
        pageSize={50}
        totalPages={1}
      />,
    );

    expect(screen.getByText("audit.title")).toBeInTheDocument();
    expect(screen.getByTestId("audit-immutable-badge")).toHaveTextContent(
      "audit.immutable_badge",
    );
    expect(screen.getByTestId("audit-filter-bar")).toBeInTheDocument();
    expect(screen.getByTestId("audit-table")).toBeInTheDocument();
  });

  it("summarises the visible slice and pages within the total", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <AuditLogsPage
        {...baseProps}
        onPageChange={onPageChange}
        search={search({ page: 2 })}
        items={[item()]}
        total={120}
        page={2}
        pageSize={50}
        totalPages={3}
      />,
    );

    const footer = screen.getByTestId("audit-pagination");

    expect(footer).toHaveTextContent("51–100");
    expect(footer).toHaveTextContent("audit.of_total");
    expect(footer).toHaveTextContent("120");
    expect(screen.getByTestId("audit-page-indicator")).toHaveTextContent(
      "2 / 3",
    );

    await user.click(screen.getByTestId("audit-next-page"));

    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("disables the edge paging buttons instead of paging past the data", () => {
    const { rerender } = render(
      <AuditLogsPage
        {...baseProps}
        search={search()}
        items={[item()]}
        total={10}
        page={1}
        pageSize={50}
        totalPages={1}
      />,
    );

    expect(screen.getByTestId("audit-prev-page")).toBeDisabled();
    expect(screen.getByTestId("audit-next-page")).toBeDisabled();

    rerender(
      <AuditLogsPage
        {...baseProps}
        search={search({ page: 2 })}
        items={[item()]}
        total={120}
        page={2}
        pageSize={50}
        totalPages={3}
      />,
    );

    expect(screen.getByTestId("audit-prev-page")).not.toBeDisabled();
    expect(screen.getByTestId("audit-next-page")).not.toBeDisabled();
  });

  it("shows the outage card instead of the ledger when the query fails", () => {
    render(
      <AuditLogsPage
        {...baseProps}
        search={search()}
        items={[]}
        total={0}
        page={1}
        pageSize={50}
        totalPages={0}
        error
      />,
    );

    expect(screen.getByTestId("backend-error")).toBeInTheDocument();
    expect(screen.queryByTestId("audit-table")).toBeNull();
    expect(screen.queryByTestId("audit-pagination")).toBeNull();
  });

  it("opens the diff inspector for the row the user picked", async () => {
    const user = userEvent.setup();

    render(
      <AuditLogsPage
        {...baseProps}
        search={search()}
        items={[item()]}
        total={1}
        page={1}
        pageSize={50}
        totalPages={1}
      />,
    );

    expect(screen.queryByTestId("audit-diff-dialog")).toBeNull();

    await user.click(screen.getByTestId("audit-inspect"));

    const dialog = screen.getByTestId("audit-diff-dialog");

    expect(within(dialog).getByText("audit.diff_title")).toBeInTheDocument();
    expect(screen.getByTestId("audit-diff-after")).toHaveTextContent(
      "financial status: refunded",
    );
  });

  it("clears the filters from the empty state it renders", async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();

    render(
      <AuditLogsPage
        {...baseProps}
        onClearFilters={onClearFilters}
        search={search({ q: "alice" })}
        items={[]}
        total={0}
        page={1}
        pageSize={50}
        totalPages={0}
      />,
    );

    expect(screen.getByText("audit.empty_filtered_title")).toBeInTheDocument();

    await user.click(screen.getByTestId("audit-empty-clear"));

    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });
});
