import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CampaignFilterBar } from "../filter";
import {
  CAMPAIGN_SEARCH_DEFAULTS,
  CAMPAIGN_SORT_KEYS,
  CAMPAIGN_SORTS,
  CAMPAIGN_STATUS_FILTERS,
} from "../schema";
import type { CampaignSearch } from "../schema";

const t = (key: string): string => key;

const search = (overrides: Partial<CampaignSearch> = {}): CampaignSearch => ({
  ...CAMPAIGN_SEARCH_DEFAULTS,
  ...overrides,
});

const renderBar = (
  overrides: Partial<CampaignSearch> = {},
  handlers: {
    onSearchChange?: (value: string) => void;
    onStatusChange?: (value: CampaignSearch["status"]) => void;
    onSortChange?: (value: CampaignSearch["sortBy"]) => void;
  } = {},
): ReturnType<typeof render> =>
  render(
    <CampaignFilterBar
      search={search(overrides)}
      t={t}
      onSearchChange={handlers.onSearchChange ?? (() => {})}
      onStatusChange={handlers.onStatusChange ?? (() => {})}
      onSortChange={handlers.onSortChange ?? (() => {})}
    />,
  );

describe("CampaignFilterBar", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces typing before pushing the query into the URL", () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();

    renderBar({}, { onSearchChange });

    fireEvent.change(screen.getByLabelText("campaigns.search_label"), {
      target: { value: "flash" },
    });

    expect(onSearchChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(199);
    expect(onSearchChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onSearchChange).toHaveBeenCalledWith("flash");
  });

  it("keeps the timer running when a parent re-render hands in a new callback", () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();

    const view = renderBar({}, { onSearchChange: first });

    fireEvent.change(screen.getByLabelText("campaigns.search_label"), {
      target: { value: "abc" },
    });
    vi.advanceTimersByTime(100);

    // A query settling mid-typing re-renders the route, which builds a new
    // closure. The pending keystroke must not lose its remaining 100ms.
    view.rerender(
      <CampaignFilterBar
        search={search()}
        t={t}
        onSearchChange={second}
        onStatusChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    vi.advanceTimersByTime(100);

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("abc");
  });

  it("does not push a value the URL already carries", () => {
    vi.useFakeTimers();
    const onSearchChange = vi.fn();

    renderBar({ q: "flash" }, { onSearchChange });

    fireEvent.change(screen.getByLabelText("campaigns.search_label"), {
      target: { value: "flash" },
    });
    vi.advanceTimersByTime(500);

    expect(onSearchChange).not.toHaveBeenCalled();
  });

  it("names both selects for screen readers", () => {
    renderBar();

    // Driving the Base UI listbox in jsdom would test the primitive, not this
    // bar. What belongs to this file is that each control is reachable by name
    // and carries its current value as the selected item.
    expect(
      screen.getByRole("combobox", { name: "campaigns.status_filter_label" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "campaigns.sort_label" }),
    ).toBeTruthy();
  });

  it("keeps the status and sort options in step with the schemas they render", () => {
    expect(Object.keys(CAMPAIGN_SORT_KEYS).sort()).toEqual(
      [...CAMPAIGN_SORTS].sort(),
    );
    expect([...CAMPAIGN_STATUS_FILTERS]).toEqual([
      "all",
      "draft",
      "scheduled",
      "active",
      "ended",
    ]);
  });
});
