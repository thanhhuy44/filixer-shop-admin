import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DashboardFilter } from "../filter";

const t = (key: string): string => key;

type FilterProps = Parameters<typeof DashboardFilter>[0];

const props = (overrides: Partial<FilterProps> = {}): FilterProps => ({
  search: { period: "7d" },
  t,
  onPeriodChange: vi.fn(),
  onCustomRangeChange: vi.fn(),
  ...overrides,
});

/**
 * `type="date"` inputs are driven with `fireEvent.change` on purpose:
 * `user-event` types into the browser's date segments, which jsdom does not
 * implement, so a `type()` here would assert against the test harness rather
 * than against the component.
 */
const setDate = (testId: string, value: string): void => {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
};

describe("DashboardFilter", () => {
  it("marks the active preset and reports a preset click", async () => {
    const user = userEvent.setup();
    const onPeriodChange = vi.fn();

    render(<DashboardFilter {...props({ onPeriodChange })} />);

    expect(screen.getByTestId("period-7d")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("period-30d")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.click(screen.getByTestId("period-30d"));

    expect(onPeriodChange).toHaveBeenCalledWith("30d");
  });

  it("opens the range inputs on custom without navigating yet", async () => {
    const user = userEvent.setup();
    const onPeriodChange = vi.fn();
    const onCustomRangeChange = vi.fn();

    render(
      <DashboardFilter {...props({ onPeriodChange, onCustomRangeChange })} />,
    );

    expect(screen.queryByTestId("range-from")).toBeNull();

    await user.click(screen.getByTestId("period-custom"));

    // The contract refuses `period=custom` without both ends, so the first
    // click must not write that URL.
    expect(screen.getByTestId("range-from")).toBeInTheDocument();
    expect(screen.getByTestId("range-to")).toBeInTheDocument();
    expect(onPeriodChange).not.toHaveBeenCalled();
    expect(onCustomRangeChange).not.toHaveBeenCalled();
  });

  it("navigates only once both ends are filled and ordered", async () => {
    const user = userEvent.setup();
    const onCustomRangeChange = vi.fn();

    render(<DashboardFilter {...props({ onCustomRangeChange })} />);

    await user.click(screen.getByTestId("period-custom"));
    setDate("range-from", "2026-11-01");

    expect(onCustomRangeChange).not.toHaveBeenCalled();

    setDate("range-to", "2026-11-05");

    expect(onCustomRangeChange).toHaveBeenCalledWith(
      "2026-11-01",
      "2026-11-05",
    );
  });

  it("refuses an inverted range instead of sending it", async () => {
    const user = userEvent.setup();
    const onCustomRangeChange = vi.fn();

    render(<DashboardFilter {...props({ onCustomRangeChange })} />);

    await user.click(screen.getByTestId("period-custom"));
    setDate("range-from", "2026-11-05");
    setDate("range-to", "2026-11-01");

    expect(onCustomRangeChange).not.toHaveBeenCalled();
  });

  it("keeps the range open and prefilled when the URL already carries one", () => {
    // A shared link (or the back button) lands on period=custom: the inputs
    // must be visible without a click.
    render(
      <DashboardFilter
        {...props({
          search: { period: "custom", from: "2026-11-01", to: "2026-11-05" },
        })}
      />,
    );

    expect(screen.getByTestId("range-from")).toHaveValue("2026-11-01");
    expect(screen.getByTestId("range-to")).toHaveValue("2026-11-05");
  });
});
