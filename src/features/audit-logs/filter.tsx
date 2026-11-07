import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { SearchIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { actionLabelKey, entityLabelKey } from "./model";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, AUDIT_PAGE_SIZES } from "./schema";
import type { AuditSearch } from "./schema";

/**
 * §4.18 filter bar. Every control writes to the URL through the route, so a
 * filtered view is shareable and the back button works.
 *
 * The date pair is the one place that keeps a draft: `from > to` is rejected by
 * the contract, and navigating on the first half of a range would clear the
 * input the user is still typing. The draft is form state, not filter state —
 * it never reaches the URL until the pair is coherent.
 */

const SEARCH_DEBOUNCE_MS = 200;

export interface AuditFilterBarProps {
  readonly search: AuditSearch;
  readonly t: (key: string) => string;
  readonly onSearchChange: (query: string) => void;
  readonly onActionChange: (action: string) => void;
  readonly onEntityTypeChange: (entityType: string) => void;
  readonly onDateChange: (
    from: string | undefined,
    to: string | undefined,
  ) => void;
  readonly onPageSizeChange: (pageSize: number) => void;
  readonly onClearFilters: () => void;
}

export const AuditFilterBar = ({
  search,
  t,
  onSearchChange,
  onActionChange,
  onEntityTypeChange,
  onDateChange,
  onPageSizeChange,
  onClearFilters,
}: AuditFilterBarProps): ReactNode => {
  const [draftQuery, setDraftQuery] = useState(search.q);
  const [draftFrom, setDraftFrom] = useState(search.from ?? "");
  const [draftTo, setDraftTo] = useState(search.to ?? "");

  // The route hands a fresh closure on every render; a re-render (a query
  // settling, a page change) must not restart the timer for a keystroke that is
  // already waiting. The ref keeps the latest callback out of the effect deps.
  const latestOnSearchChange = useRef(onSearchChange);
  useEffect(() => {
    latestOnSearchChange.current = onSearchChange;
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      if (draftQuery !== search.q) latestOnSearchChange.current(draftQuery);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draftQuery, search.q]);

  const commitRange = (from: string, to: string): void => {
    setDraftFrom(from);
    setDraftTo(to);

    if (from !== "" && to !== "" && from > to) return;

    onDateChange(from === "" ? undefined : from, to === "" ? undefined : to);
  };

  const hasFilters =
    search.q !== "" ||
    search.action !== "all" ||
    search.entityType !== "all" ||
    search.from !== undefined ||
    search.to !== undefined;

  return (
    <div
      data-testid="audit-filter-bar"
      className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end"
    >
      <div className="relative lg:w-72">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          value={draftQuery}
          onChange={(event) => setDraftQuery(event.target.value)}
          aria-label={t("audit.search_label")}
          placeholder={t("audit.search_placeholder")}
          className="pl-8"
          data-testid="audit-search"
        />
      </div>

      <Select
        value={search.action}
        onValueChange={(value) => {
          if (value !== null) onActionChange(value);
        }}
      >
        <SelectTrigger
          className="w-52"
          aria-label={t("audit.action_filter_label")}
          data-testid="audit-action-filter"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("audit.filter_all_actions")}</SelectItem>
          {AUDIT_ACTIONS.map((action) => (
            <SelectItem key={action} value={action}>
              {t(actionLabelKey(action))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={search.entityType}
        onValueChange={(value) => {
          if (value !== null) onEntityTypeChange(value);
        }}
      >
        <SelectTrigger
          className="w-44"
          aria-label={t("audit.entity_filter_label")}
          data-testid="audit-entity-filter"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t("audit.filter_all_entities")}</SelectItem>
          {AUDIT_ENTITY_TYPES.map((entityType) => (
            <SelectItem key={entityType} value={entityType}>
              {t(entityLabelKey(entityType))}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-from" className="text-2xs">
            {t("audit.range_from")}
          </Label>
          <Input
            id="audit-from"
            data-testid="audit-from"
            type="date"
            className="h-7 w-36"
            value={draftFrom}
            onChange={(event) => commitRange(event.target.value, draftTo)}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-to" className="text-2xs">
            {t("audit.range_to")}
          </Label>
          <Input
            id="audit-to"
            data-testid="audit-to"
            type="date"
            className="h-7 w-36"
            value={draftTo}
            onChange={(event) => commitRange(draftFrom, event.target.value)}
          />
        </div>
      </div>

      <Select
        value={String(search.pageSize)}
        onValueChange={(value) => {
          if (value !== null) onPageSizeChange(Number(value));
        }}
      >
        <SelectTrigger
          className="w-28"
          aria-label={t("audit.page_size_label")}
          data-testid="audit-page-size"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {AUDIT_PAGE_SIZES.map((size) => (
            <SelectItem key={size} value={String(size)}>
              {size}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters ? (
        <Button
          variant="ghost"
          size="sm"
          data-testid="audit-clear-filters"
          onClick={onClearFilters}
        >
          <XIcon aria-hidden="true" />
          {t("audit.clear_filters")}
        </Button>
      ) : null}
    </div>
  );
};
