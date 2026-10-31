import type { StatusFilter } from "./model";
import { PRODUCT_STATUSES } from "./model";

/**
 * URL contract for `/admin/products` — `?q=`, `?status=` (spec §4.5). This
 * module owns what the URL may contain; the route only wires it into
 * `validateSearch`, and nothing else re-declares these values.
 *
 * The normalisation is the same hand-written guard the route used before the
 * extraction, moved verbatim: a hand-crafted URL is untrusted input, so an
 * unknown `status` falls back to `all` instead of failing the navigation.
 * Swapping this for a zod schema is a semantic change (parse and drop instead
 * of defaulting) and needs its own PR with tests, not a move PR.
 */

export interface ProductsSearch {
  readonly q: string;
  readonly status: StatusFilter;
}

const isStatusFilter = (value: unknown): value is StatusFilter =>
  value === "all" ||
  (typeof value === "string" &&
    PRODUCT_STATUSES.includes(value as (typeof PRODUCT_STATUSES)[number]));

/** Defaults every absent or invalid param, so the page always has a full state. */
export const productsSearchFrom = (
  search: Record<string, unknown>,
): ProductsSearch => ({
  q: typeof search.q === "string" ? search.q : "",
  status: isStatusFilter(search.status) ? search.status : "all",
});
