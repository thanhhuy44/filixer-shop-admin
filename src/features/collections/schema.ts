import type { CollectionStatusFilter, CollectionTypeFilter } from "./model";

/**
 * URL contract for `/admin/collections` — `?q=`, `?type=`, `?status=`
 * (spec §4.9). This module owns what the URL may contain; the route only wires
 * it into `validateSearch`, and nothing else re-declares these values.
 *
 * The normalisation is the same hand-written guard the route used before the
 * extraction, moved verbatim: a hand-crafted URL is untrusted input, so an
 * unknown `type` falls back to `all` instead of failing the whole navigation.
 * Swapping this for a zod schema is a semantic change (it would parse and drop
 * keys instead of defaulting them) and needs its own PR with tests, not a move
 * PR.
 */

export const COLLECTION_TYPE_FILTERS = ["all", "manual", "smart"] as const;

export const COLLECTION_STATUS_FILTERS = ["all", "published", "draft"] as const;

const isTypeFilter = (value: unknown): value is CollectionTypeFilter =>
  typeof value === "string" &&
  COLLECTION_TYPE_FILTERS.includes(value as CollectionTypeFilter);

const isStatusFilter = (value: unknown): value is CollectionStatusFilter =>
  typeof value === "string" &&
  COLLECTION_STATUS_FILTERS.includes(value as CollectionStatusFilter);

export interface CollectionsSearch {
  readonly q: string;
  readonly type: CollectionTypeFilter;
  readonly status: CollectionStatusFilter;
}

/** Defaults every absent or invalid param, so the page always has a full state. */
export const collectionsSearchFrom = (
  search: Record<string, unknown>,
): CollectionsSearch => ({
  q: typeof search.q === "string" ? search.q : "",
  type: isTypeFilter(search.type) ? search.type : "all",
  status: isStatusFilter(search.status) ? search.status : "all",
});
