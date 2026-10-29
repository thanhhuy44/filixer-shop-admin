/**
 * Product list domain model (TASK-2.3). Pure data + pure helpers so the table,
 * the filter bar and the batch bar can be unit tested without a router or the
 * oRPC client. Rows arrive as props today; `listProducts` will map into
 * `Product` when the catalog procedures land (TASK-2.2).
 */

export type ProductStatus = "active" | "draft" | "archived";

export interface Product {
  readonly id: string;
  readonly title: string;
  readonly sku: string;
  readonly status: ProductStatus;
  /** Sum of variant stock, as the list column shows it. */
  readonly inventory: number;
  /** VND minor-free integers; the list renders a range when min !== max. */
  readonly priceMin: number;
  readonly priceMax: number;
  readonly category: string;
  readonly updatedAt: string;
  readonly thumbnailUrl?: string;
}

export const LOW_STOCK_THRESHOLD = 5;

export const PRODUCT_STATUSES: readonly ProductStatus[] = [
  "active",
  "draft",
  "archived",
];

/** Spec §3.2: Active emerald, Draft neutral zinc, Archived muted slate. */
export const STATUS_TONE: Record<ProductStatus, string> = {
  active: "border-success/40 bg-success-soft text-success",
  draft: "border-border bg-surface-raised text-fg-secondary",
  archived: "border-border bg-muted text-muted-foreground",
};

export type StatusFilter = ProductStatus | "all";

/** `150.000 ₫ - 350.000 ₫`; a single price when the range collapses. */
export const formatPriceRange = (min: number, max: number): string => {
  const format = new Intl.NumberFormat("vi-VN").format;

  return min === max
    ? `${format(min)} ₫`
    : `${format(min)} ₫ - ${format(max)} ₫`;
};

export const isLowStock = (inventory: number): boolean =>
  inventory <= LOW_STOCK_THRESHOLD;

/** Case-insensitive match over title and SKU, which is what the search box means. */
export const matchesQuery = (product: Product, query: string): boolean => {
  const needle = query.trim().toLowerCase();

  if (!needle) return true;

  return (
    product.title.toLowerCase().includes(needle) ||
    product.sku.toLowerCase().includes(needle)
  );
};

export const filterProducts = (
  products: readonly Product[],
  status: StatusFilter,
  query: string,
): readonly Product[] =>
  products.filter(
    (product) =>
      (status === "all" || product.status === status) &&
      matchesQuery(product, query),
  );

export const countByStatus = (
  products: readonly Product[],
): Readonly<Record<StatusFilter, number>> => ({
  all: products.length,
  active: products.filter((product) => product.status === "active").length,
  draft: products.filter((product) => product.status === "draft").length,
  archived: products.filter((product) => product.status === "archived").length,
});

export const toggleSelection = (
  selection: readonly string[],
  id: string,
): readonly string[] =>
  selection.includes(id)
    ? selection.filter((candidate) => candidate !== id)
    : [...selection, id];

export const toggleAll = (
  selection: readonly string[],
  visibleIds: readonly string[],
): readonly string[] => {
  const allSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selection.includes(id));

  return allSelected
    ? selection.filter((id) => !visibleIds.includes(id))
    : [...new Set([...selection, ...visibleIds])];
};

export const clearSelection = (): readonly string[] => [];
