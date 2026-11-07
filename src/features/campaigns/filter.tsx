import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { SearchIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  CAMPAIGN_SORT_KEYS,
  CAMPAIGN_SORTS,
  CAMPAIGN_STATUS_FILTERS,
} from "./schema";
import type {
  CampaignSearch,
  CampaignSort,
  CampaignStatusFilter,
} from "./schema";

/**
 * Campaign filter bar — TASK-9.3. Every control writes to the URL through the
 * route, and `query.ts` turns that URL into the procedure input, so there is
 * exactly one path from a control to the server.
 *
 * Search is debounced 200ms: typing must not push a history entry (and a
 * request) per keystroke. The debounce is a timer, not derived state.
 */

const SEARCH_DEBOUNCE_MS = 200;

export interface CampaignFilterBarProps {
  readonly search: CampaignSearch;
  readonly t: (key: string) => string;
  readonly onSearchChange: (query: string) => void;
  readonly onStatusChange: (status: CampaignStatusFilter) => void;
  readonly onSortChange: (sortBy: CampaignSort) => void;
}

export const CampaignFilterBar = ({
  search,
  t,
  onSearchChange,
  onStatusChange,
  onSortChange,
}: CampaignFilterBarProps): ReactNode => {
  const [draft, setDraft] = useState(search.q);

  // The route hands a fresh closure on every render, and a re-render (a query
  // settling, a tab switch) must not restart the 200ms timer and delay a
  // keystroke that was already waiting. The ref keeps the latest callback out of
  // the effect's dependency list.
  const latestOnSearchChange = useRef(onSearchChange);
  useEffect(() => {
    latestOnSearchChange.current = onSearchChange;
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      if (draft !== search.q) latestOnSearchChange.current(draft);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draft, search.q]);

  return (
    <div
      data-testid="campaign-filter-bar"
      className="flex flex-col gap-3 md:flex-row md:items-center"
    >
      <div className="relative md:w-72">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t("campaigns.search_label")}
          placeholder={t("campaigns.search_placeholder")}
          className="pl-8"
        />
      </div>

      <Select
        value={search.status}
        onValueChange={(value) => onStatusChange(value as CampaignStatusFilter)}
      >
        <SelectTrigger
          className="w-44"
          aria-label={t("campaigns.status_filter_label")}
          data-testid="campaign-status-filter"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CAMPAIGN_STATUS_FILTERS.map((value) => (
            <SelectItem key={value} value={value}>
              {t(`campaigns.status_filter.${value}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={search.sortBy}
        onValueChange={(value) => onSortChange(value as CampaignSort)}
      >
        <SelectTrigger
          className="w-52"
          aria-label={t("campaigns.sort_label")}
          data-testid="campaign-sort"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CAMPAIGN_SORTS.map((value) => (
            <SelectItem key={value} value={value}>
              {t(CAMPAIGN_SORT_KEYS[value])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
