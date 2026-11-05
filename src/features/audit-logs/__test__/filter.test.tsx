import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuditFilterBar } from "../filter";
import { AUDIT_SEARCH_DEFAULTS } from "../schema";
import type { AuditSearch } from "../schema";

const t = (key: string): string => key;

const search = (overrides: Partial<AuditSearch> = {}): AuditSearch => ({
  ...AUDIT_SEARCH_DEFAULTS,
  ...overrides,
});

const renderBar = (
  overrides: Partial<AuditSearch> = {},
  handlers: {
    onSearchChange?: (value: string) => void;
    onActionChange?: (value: string) => void;
    onEntityTypeChange?: (value: string) => void;
    onDateChange?: (from: string | undefined, to: string | undefined) => void;
    onPageSizeChange?: (value: number) => void;
    onClearFilters?: () => void;
  } = {},
): ReturnType<typeof render> =>
  render(
    <AuditFilterBar
      search={search(overrides)}
      t={t}
      onSearchChange={handlers.onSearchChange ?? (() => {})}
      onActionChange={handlers.onActionChange ?? (() => {})}
      onEntityTypeChange={handlers.onEntityTypeChange ?? (() => {})}
      onDateChange={handlers.onDateChange ?? (() => {})}
      onPageSizeChange={handlers.onPageSizeChange ?? (() => {})}
      onClearFilters={handlers.onClearFilters ?? (() => {})}
    />,
  );

describe("AuditFilterBar", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces typing before pushing the query into the URL", () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();

    renderBar({}, { onSearchChange });

    fireEvent.change(screen.getByLabelText("audit.search_label"), {
      target: { value: "alice" },
    });

    expect(onSearchChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(199);
    expect(onSearchChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onSearchChange).toHaveBeenCalledWith("alice");
  });

  it("does not push a value the URL already carries", () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();

    renderBar({ q: "alice" }, { onSearchChange });

    fireEvent.change(screen.getByLabelText("audit.search_label"), {
      target: { value: "alice" },
    });
    vi.advanceTimersByTime(500);

    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it("pushes a one-sided range, which the contract accepts", () => {
    const onDateChange = vi.fn();

    renderBar({}, { onDateChange });

    fireEvent.change(screen.getByTestId("audit-from"), {
      target: { value: "2026-11-01" },
    });

    expect(onDateChange).toHaveBeenCalledWith("2026-11-01", undefined);
  });

  it("refuses an inverted range and keeps the draft on screen", () => {
    const onDateChange = vi.fn();

    renderBar({}, { onDateChange });

    fireEvent.change(screen.getByTestId("audit-from"), {
      target: { value: "2026-11-05" },
    });
    fireEvent.change(screen.getByTestId("audit-to"), {
      target: { value: "2026-11-01" },
    });

    // Only the first, valid call went out; the inverted pair never reached the
    // URL, so the input the user is still editing does not get reset.
    expect(onDateChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("audit-to")).toHaveValue("2026-11-01");
  });

  it("offers a clear action only when something is filtered", async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();

    const { rerender } = renderBar({}, { onClearFilters });

    expect(screen.queryByTestId("audit-clear-filters")).toBeNull();

    rerender(
      <AuditFilterBar
        search={search({ action: "order.refund" })}
        t={t}
        onSearchChange={() => {}}
        onActionChange={() => {}}
        onEntityTypeChange={() => {}}
        onDateChange={() => {}}
        onPageSizeChange={() => {}}
        onClearFilters={onClearFilters}
      />,
    );

    await user.click(screen.getByTestId("audit-clear-filters"));

    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it("names each select for screen readers", () => {
    renderBar();

    // Driving the Base UI listbox in jsdom would test the primitive, not this
    // bar. What belongs here is that every control is reachable by name.
    expect(
      screen.getByRole("combobox", { name: "audit.action_filter_label" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "audit.entity_filter_label" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "audit.page_size_label" }),
    ).toBeTruthy();
  });

  it("shows the current filter values it was given", () => {
    renderBar({ from: "2026-11-01", to: "2026-11-05" });

    expect(screen.getByTestId("audit-from")).toHaveValue("2026-11-01");
    expect(screen.getByTestId("audit-to")).toHaveValue("2026-11-05");
  });
});
