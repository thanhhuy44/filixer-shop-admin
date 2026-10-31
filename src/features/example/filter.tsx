import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useNavigate, useSearch } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { ExampleSearchParams } from "./schema";

const SEARCH_DEBOUNCE_MS = 300;

const STATUS_OPTIONS: ReadonlyArray<{
  readonly value: ExampleSearchParams["status"];
  readonly label: string;
}> = [
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
];

const isStatus = (
  value: string | null,
): value is ExampleSearchParams["status"] =>
  value === "active" || value === "draft";

const statusLabel = (value: string): string =>
  STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value;

/**
 * URL-backed filter. The route search params are the single source of truth:
 * the initial values come from `useSearch`, committed edits navigate back into
 * it, and SSR renders the same values the client hydrates (no mismatch).
 *
 * The text input keeps a local draft so fast typing is not lost to an async
 * navigation; the draft is flushed after a short pause. Status commits
 * immediately because a select change is a single discrete action.
 */
export const Filter = (): ReactNode => {
  const { search = "", status } = useSearch({ from: "/example" });
  const navigate = useNavigate({ from: "/example" });

  const [draft, setDraft] = useState(search);
  const pushedSearch = useRef(search);

  // Adopt URL changes we did not push ourselves (back/forward, external
  // links) without clobbering an in-flight edit.
  useEffect(() => {
    if (search === pushedSearch.current) return;

    pushedSearch.current = search;
    setDraft(search);
  }, [search]);

  // Timer, not derived state: keeps the URL quiet while the user types, then
  // commits the settled value so the loader/query key can change once.
  useEffect(() => {
    if (draft === search) return;

    const timer = setTimeout(() => {
      pushedSearch.current = draft;

      void navigate({
        search: (prev) => ({ ...prev, search: draft || undefined }),
        replace: true,
      });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [draft, search, navigate]);

  const setStatus = (value: ExampleSearchParams["status"]): void => {
    void navigate({
      search: (prev) => ({ ...prev, status: value }),
      replace: true,
    });
  };

  return (
    <div
      data-testid="example-filter"
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
    >
      <div className="flex flex-col gap-1.5 sm:w-72">
        <Label htmlFor="example-search">Search</Label>
        <div className="relative">
          <SearchIcon
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="example-search"
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Search examples..."
            className="pl-8"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="example-status">Status</Label>
        <Select
          value={status}
          onValueChange={(value) => {
            if (isStatus(value)) setStatus(value);
          }}
        >
          <SelectTrigger id="example-status" className="w-40">
            <SelectValue>{(value: string) => statusLabel(value)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};
