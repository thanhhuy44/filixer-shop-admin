import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { SearchIcon, TagIcon } from "lucide-react";

import { Input } from "@/components/ui/input";

/**
 * Customer filter bar — Screen 13 §4.13. Search and tag are both URL state;
 * they are debounced only so the URL is not rewritten on every keystroke, which
 * is the same reason the products filter debounces.
 */

const SEARCH_DEBOUNCE_MS = 200;

export interface CustomerFilterProps {
  readonly q: string;
  readonly tag: string;
  readonly t: (key: string) => string;
  readonly onSearchChange: (value: string) => void;
  readonly onTagChange: (value: string) => void;
}

export const CustomerFilter = ({
  q,
  tag,
  t,
  onSearchChange,
  onTagChange,
}: CustomerFilterProps): ReactNode => {
  const [draftQuery, setDraftQuery] = useState(q);
  const [draftTag, setDraftTag] = useState(tag);

  // Timers, not derived state: they exist to keep the URL quiet while typing.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (draftQuery !== q) onSearchChange(draftQuery);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draftQuery, q, onSearchChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (draftTag !== tag) onTagChange(draftTag);
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draftTag, tag, onTagChange]);

  return (
    <div
      data-testid="customer-filter"
      className="flex flex-col gap-3 md:flex-row md:items-center"
    >
      <div className="relative md:w-80">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          value={draftQuery}
          onChange={(event) => setDraftQuery(event.target.value)}
          aria-label={t("customers.search_label")}
          placeholder={t("customers.search_placeholder")}
          className="pl-8"
        />
      </div>

      <div className="relative md:w-56">
        <TagIcon
          aria-hidden="true"
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-fg-secondary"
        />
        <Input
          value={draftTag}
          onChange={(event) => setDraftTag(event.target.value)}
          aria-label={t("customers.tag_label")}
          placeholder={t("customers.tag_placeholder")}
          className="pl-8"
        />
      </div>
    </div>
  );
};
