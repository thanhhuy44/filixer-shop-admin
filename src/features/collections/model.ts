/**
 * Collection list domain model (TASK-3.2). Pure data + pure helpers, no router
 * and no oRPC import, so the table, the filter bar and the page can be tested
 * without either. Rows arrive as props until TASK-3.1's procedures are wired.
 *
 * Copy and tones follow spec §4.9 (Screen 9) and the token rule: semantic
 * classes only, the same shape as `products/model.ts` `STATUS_TONE`.
 */
import type { Locale } from "@/i18n/locale";
import { STORE_TIME_ZONE } from "@/lib/datetime";

export const COLLECTION_TYPES = ["manual", "smart"] as const;

export type CollectionType = (typeof COLLECTION_TYPES)[number];

export type CollectionTypeFilter = CollectionType | "all";

export type CollectionStatus = "published" | "draft";

export type CollectionStatusFilter = CollectionStatus | "all";

export interface Collection {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly type: CollectionType;
  readonly isPublished: boolean;
  readonly productCount: number;
  readonly imageUrl?: string | null;
  readonly updatedAt: string;
}

/** Smart = curated by rules, manual = curated by hand (spec §4.9 col 3). */
export const TYPE_TONE: Record<CollectionType, string> = {
  smart: "border-accent/40 bg-accent-soft text-accent",
  manual: "border-border bg-muted text-fg-secondary",
};

export const STATUS_TONE: Record<CollectionStatus, string> = {
  published: "border-success/40 bg-success-soft text-success",
  draft: "border-border bg-surface-raised text-fg-secondary",
};

export const TYPE_ICON: Record<CollectionType, "sparkles" | "layers"> = {
  smart: "sparkles",
  manual: "layers",
};

export const statusOf = (collection: Collection): CollectionStatus =>
  collection.isPublished ? "published" : "draft";

export interface CollectionFilters {
  readonly query: string;
  readonly type: CollectionTypeFilter;
  readonly status: CollectionStatusFilter;
}

/** Case-insensitive over title and slug, which is what the search box means. */
export const matchesCollection = (
  collection: Collection,
  filters: CollectionFilters,
): boolean => {
  const needle = filters.query.trim().toLowerCase();

  if (
    needle &&
    !collection.title.toLowerCase().includes(needle) &&
    !collection.slug.toLowerCase().includes(needle)
  ) {
    return false;
  }

  if (filters.type !== "all" && collection.type !== filters.type) return false;

  if (filters.status !== "all" && statusOf(collection) !== filters.status) {
    return false;
  }

  return true;
};

export const filterCollections = (
  collections: readonly Collection[],
  filters: CollectionFilters,
): readonly Collection[] =>
  collections.filter((collection) => matchesCollection(collection, filters));

export const countByType = (
  collections: readonly Collection[],
): Readonly<Record<CollectionTypeFilter, number>> => ({
  all: collections.length,
  manual: collections.filter((item) => item.type === "manual").length,
  smart: collections.filter((item) => item.type === "smart").length,
});

export const countByStatus = (
  collections: readonly Collection[],
): Readonly<Record<CollectionStatusFilter, number>> => ({
  all: collections.length,
  published: collections.filter((item) => item.isPublished).length,
  draft: collections.filter((item) => !item.isPublished).length,
});

/** Spec §4.10: the slug input validates this exact pattern. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isSlug = (value: string): boolean => SLUG_PATTERN.test(value);

/**
 * Title -> slug, including Vietnamese diacritics (`Áo thun đỏ` -> `ao-thun-do`),
 * because the editor auto-fills the slug until the user edits it by hand.
 */
export const slugify = (title: string): string =>
  title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const UPDATED_FORMATS: Readonly<Record<Locale, Intl.DateTimeFormat>> = {
  vi: new Intl.DateTimeFormat("vi-VN", {
    timeZone: STORE_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }),
  en: new Intl.DateTimeFormat("en-GB", {
    timeZone: STORE_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }),
};

/**
 * Store-local timestamp in the UI locale, with a fixed timezone so the server
 * render and the browser agree. Formatters are module-level: `Intl` objects are
 * expensive to build and the set of locales is closed.
 */
export const formatUpdatedAt = (iso: string, locale: Locale = "vi"): string => {
  const date = new Date(iso);

  return Number.isNaN(date.getTime())
    ? "—"
    : UPDATED_FORMATS[locale].format(date);
};
