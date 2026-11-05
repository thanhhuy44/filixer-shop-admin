import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  DASHBOARD_PERIOD_KEYS,
  DASHBOARD_PERIODS,
  resolvePeriod,
} from "./schema";
import type { DashboardPeriod, DashboardSearch } from "./schema";

/**
 * §4.1 period control — the one piece of state on this screen the user changes.
 *
 * The window lives in the URL (anti-useState rule), so the presets navigate
 * immediately and the browser back button walks the windows the user tried.
 *
 * `custom` is the exception: the contract requires **both** ends before
 * `period=custom` may appear (`period_range_required`), so the two date inputs
 * are a draft held locally and the URL only changes once both are filled and
 * ordered. Navigating on the first click would put the screen in a window the
 * contract refuses, and the user would see an empty dashboard instead of the
 * previous period.
 */

const PRESET_PERIODS = DASHBOARD_PERIODS.filter(
  (period) => period !== "custom",
);

export interface DashboardFilterProps {
  readonly search: DashboardSearch;
  readonly t: (key: string) => string;
  readonly onPeriodChange: (period: DashboardPeriod) => void;
  readonly onCustomRangeChange: (from: string, to: string) => void;
}

export const DashboardFilter = ({
  search,
  t,
  onPeriodChange,
  onCustomRangeChange,
}: DashboardFilterProps): ReactNode => {
  const [rangeOpen, setRangeOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(search.from ?? "");
  const [draftTo, setDraftTo] = useState(search.to ?? "");

  // `rangeOpen` only covers "the user just clicked custom and has not picked a
  // range yet"; once the URL says custom the inputs must stay open even after a
  // reload or a back navigation.
  const period = resolvePeriod(search);
  const showRange = rangeOpen || period === "custom";

  const applyRange = (from: string, to: string): void => {
    setDraftFrom(from);
    setDraftTo(to);

    if (from === "" || to === "" || from > to) return;

    onCustomRangeChange(from, to);
  };

  return (
    <div
      data-testid="dashboard-filter"
      className="flex flex-wrap items-center gap-2"
    >
      <div
        role="group"
        aria-label={t("dashboard.period_label")}
        className="flex items-center gap-1"
      >
        {PRESET_PERIODS.map((preset) => (
          <Button
            key={preset}
            size="xs"
            variant={period === preset ? "secondary" : "ghost"}
            aria-pressed={period === preset}
            data-testid={`period-${preset}`}
            onClick={() => {
              setRangeOpen(false);
              onPeriodChange(preset);
            }}
          >
            {t(DASHBOARD_PERIOD_KEYS[preset])}
          </Button>
        ))}
        <Button
          size="xs"
          variant={showRange ? "secondary" : "ghost"}
          aria-pressed={showRange}
          aria-expanded={showRange}
          data-testid="period-custom"
          onClick={() => setRangeOpen(true)}
        >
          {t(DASHBOARD_PERIOD_KEYS.custom)}
        </Button>
      </div>

      {showRange ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="dashboard-range-from" className="text-2xs">
              {t("dashboard.range_from")}
            </Label>
            <Input
              id="dashboard-range-from"
              data-testid="range-from"
              type="date"
              className="h-7 w-36"
              value={draftFrom}
              onChange={(event) => applyRange(event.target.value, draftTo)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="dashboard-range-to" className="text-2xs">
              {t("dashboard.range_to")}
            </Label>
            <Input
              id="dashboard-range-to"
              data-testid="range-to"
              type="date"
              className="h-7 w-36"
              value={draftTo}
              onChange={(event) => applyRange(draftFrom, event.target.value)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};
