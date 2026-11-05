import { renderToString } from "react-dom/server";

import { describe, expect, it, vi } from "vitest";

import { AuditLogsPage } from "@/features/audit-logs";
import { AUDIT_SEARCH_DEFAULTS } from "@/features/audit-logs/schema";
import { DashboardPage } from "@/features/dashboard";
import { dashboardQueryFlags } from "@/features/dashboard/model";

const t = (key: string): string => key;

/**
 * SSR smoke test for the two Phase 10 screens.
 *
 * `renderToString` runs the components **outside** the browser: a `window`,
 * `document` or `localStorage` read during render throws here instead of
 * producing a hydration mismatch in production, where the symptom is a page
 * that re-renders itself once and a console error nobody reads.
 *
 * It is deliberately not a full hydration diff (that needs a second render into
 * a live DOM and a console spy); it is the cheap half that catches the common
 * cause, and it runs on every `verify`.
 */

const noop = (): void => {};

describe("SSR smoke", () => {
  it("renders the audit trail without touching the browser", () => {
    const html = renderToString(
      <AuditLogsPage
        search={AUDIT_SEARCH_DEFAULTS}
        items={[
          {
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
            userAgent: null,
          },
        ]}
        total={1}
        page={1}
        pageSize={50}
        totalPages={1}
        locale="vi"
        t={t}
        onRetry={noop}
        onSearchChange={noop}
        onActionChange={noop}
        onEntityTypeChange={noop}
        onDateChange={noop}
        onPageSizeChange={noop}
        onPageChange={noop}
        onClearFilters={noop}
      />,
    );

    expect(html).toContain('data-testid="audit-page"');
    expect(html).toContain("Nguyễn Văn An");
    // The timestamp is formatted from a fixed ISO string, so the server output
    // is reproducible — a `new Date()` at render time would not be.
    expect(html).toMatch(/\d{2}:\d{2}:\d{2}/);
  });

  it("renders the financial dashboard without touching the browser", () => {
    const flags = dashboardQueryFlags("owner");
    const state = {
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn(),
      data: undefined,
    };

    const html = renderToString(
      <DashboardPage
        search={{ period: "7d" }}
        flags={flags}
        summary={{
          grossSales: 128450000,
          netSales: 120000000,
          totalOrders: 342,
          aov: 375000,
          pendingFulfillment: 18,
          salesTrend: [],
          lowStockItems: [],
          recentOrders: [],
          topProducts: [],
        }}
        ops={null}
        summaryState={state}
        opsState={state}
        locale="vi"
        t={t}
        onPeriodChange={noop}
        onCustomRangeChange={noop}
        onOpenInventory={noop}
        onOpenOrder={noop}
        onOpenOrders={noop}
        onOpenPendingFulfillment={noop}
      />,
    );

    expect(html).toContain('data-testid="dashboard-page"');
    expect(html).toContain("128.450.000 ₫");
  });
});
