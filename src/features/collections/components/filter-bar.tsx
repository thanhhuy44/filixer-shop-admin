import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { PlusIcon, SearchIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import type { CollectionStatusFilter, CollectionTypeFilter } from "../model";

/**
 * Filter bar — spec §4.9. Search is debounced 200ms before it reaches the URL
 * (`?q=`), the type tabs bind `?type=` and the status select binds `?status=`,
 * so a filtered view is shareable and reloadable. Counts come from the caller
 * and are computed over the unfiltered set.
 *
 * The input keeps a local draft for responsiveness, but the URL stays the
 * source of truth:
 * - the timer lives in a ref and is cleared on every keystroke and on unmount,
 *   so one burst of typing produces exactly one navigation;
 * - `onQueryChange` is read through a ref, so an inline arrow from the route
 *   cannot re-trigger the debounce on every parent render;
 * - when `query` changes from outside (clear-filters, back/forward), the draft
 *   follows it and any pending push is dropped — otherwise "clear filters"
 *   would resurrect `?q=` a moment later.
 */

const SEARCH_DEBOUNCE_MS = 200;

export interface CollectionsFilterBarProps {
  readonly query: string;
  readonly type: CollectionTypeFilter;
  readonly status: CollectionStatusFilter;
  readonly typeCounts: Readonly<Record<CollectionTypeFilter, number>>;
  readonly canWrite: boolean;
  readonly t: (key: string) => string;
  readonly onQueryChange: (value: string) => void;
  readonly onTypeChange: (value: CollectionTypeFilter) => void;
  readonly onStatusChange: (value: CollectionStatusFilter) => void;
  readonly onCreate?: () => void;
}

export const CollectionsFilterBar = ({
  query,
  type,
  status,
  typeCounts,
  canWrite,
  t,
  onQueryChange,
  onTypeChange,
  onStatusChange,
  onCreate,
}: CollectionsFilterBarProps): ReactNode => {
  const [draft, setDraft] = useState(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushed = useRef(query);
  const onQueryChangeRef = useRef(onQueryChange);

  useEffect(() => {
    onQueryChangeRef.current = onQueryChange;
  }, [onQueryChange]);

  useEffect(() => {
    if (query === pushed.current) return;

    // External change (clear filters, history navigation): adopt it and cancel
    // the pending push so the old text cannot come back.
    pushed.current = query;
    setDraft(query);

    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, [query]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const changeQuery = (value: string): void => {
    setDraft(value);

    if (timer.current) clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      timer.current = null;
      pushed.current = value;
      onQueryChangeRef.current(value);
    }, SEARCH_DEBOUNCE_MS);
  };

  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-secondary"
          />
          <Input
            value={draft}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder={t("collections.search_placeholder")}
            aria-label={t("collections.search_placeholder")}
            className="h-9 pl-8"
            data-testid="collections-search"
          />
        </div>

        <Tabs
          value={type}
          onValueChange={(value) => onTypeChange(value as CollectionTypeFilter)}
        >
          <TabsList>
            <TabsTrigger value="all" data-testid="collections-type-all">
              {t("collections.type_all")} ({typeCounts.all})
            </TabsTrigger>
            <TabsTrigger value="manual" data-testid="collections-type-manual">
              {t("collections.type_manual")} ({typeCounts.manual})
            </TabsTrigger>
            <TabsTrigger value="smart" data-testid="collections-type-smart">
              {t("collections.type_smart")} ({typeCounts.smart})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <Select
          value={status}
          onValueChange={(value) =>
            onStatusChange(value as CollectionStatusFilter)
          }
        >
          <SelectTrigger
            className="h-9 w-36"
            aria-label={t("collections.col_status")}
            data-testid="collections-status-filter"
          >
            <SelectValue>
              {(value: string) => t(`collections.status_${value}`)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("collections.status_all")}</SelectItem>
            <SelectItem value="published">
              {t("collections.status_published")}
            </SelectItem>
            <SelectItem value="draft">
              {t("collections.status_draft")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      {canWrite ? (
        <Button onClick={onCreate} data-testid="collections-create">
          <PlusIcon aria-hidden="true" />
          {t("collections.create")}
        </Button>
      ) : (
        <p
          className="text-xs text-fg-secondary"
          data-testid="collections-read-only"
        >
          {t("collections.read_only")}
        </p>
      )}
    </div>
  );
};
