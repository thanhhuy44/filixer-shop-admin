import { useEffect, useState } from "react";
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

import { PRODUCT_STATUSES } from "./model";
import type { StatusFilter } from "./model";

/**
 * Filter bar — spec §3.2 / TASK-2.3. Search is debounced 200ms before it is
 * pushed into the URL (`?q=`), status tabs bind `?status=`, and the category
 * select is a local value until the category procedure exists.
 *
 * The category select is **controlled and starts empty** on purpose. It used to
 * take `defaultValue={categories[0]}`: uncontrolled, seeded from data that
 * arrives after mount, so Base UI warned about changing an uncontrolled
 * default — and on first paint the trigger named a category while the list
 * showed every product. A control must not claim a filter that is not applied;
 * it says "all categories" until `ListProductsInputSchema` learns `category`.
 */

const SEARCH_DEBOUNCE_MS = 200;

export interface FilterBarProps {
  readonly query: string;
  readonly status: StatusFilter;
  readonly counts: Readonly<Record<StatusFilter, number>>;
  readonly categories: readonly string[];
  readonly t: (key: string) => string;
  readonly onQueryChange: (value: string) => void;
  readonly onStatusChange: (value: StatusFilter) => void;
  readonly onCreate?: () => void;
}

export const FilterBar = ({
  query,
  status,
  counts,
  categories,
  t,
  onQueryChange,
  onStatusChange,
  onCreate,
}: FilterBarProps): ReactNode => {
  const [draft, setDraft] = useState(query);
  const [category, setCategory] = useState<string>("");

  // Debounce is a timer, not derived state: it exists to keep the URL quiet
  // while the user types.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (draft !== query) onQueryChange(draft);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draft, query, onQueryChange]);

  return (
    <div
      data-testid="filter-bar"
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
          aria-label={t("products.search_label")}
          placeholder={t("products.search_placeholder")}
          className="pl-8"
        />
      </div>

      <Tabs
        value={status}
        onValueChange={(value) => onStatusChange(value as StatusFilter)}
      >
        <TabsList>
          {(["all", ...PRODUCT_STATUSES] as const).map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`products.status_filter.${value}`)} ({counts[value]})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="md:ml-auto">
        <Select
          value={category}
          onValueChange={(value) => setCategory(value ?? "")}
        >
          <SelectTrigger className="w-44" aria-label={t("products.category")}>
            <SelectValue placeholder={t("products.category_all")} />
          </SelectTrigger>
          <SelectContent>
            {categories.map((option) => (
              <SelectItem key={option} value={option}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button onClick={onCreate}>
        <PlusIcon aria-hidden="true" />
        {t("products.add")}
      </Button>
    </div>
  );
};
