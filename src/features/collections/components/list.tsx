import type { ReactNode } from "react";

import {
  FolderTreeIcon,
  LayersIcon,
  MoreHorizontalIcon,
  PencilIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Locale } from "@/i18n/locale";

import type { Collection } from "../model";
import { formatUpdatedAt, STATUS_TONE, statusOf, TYPE_TONE } from "../model";

/**
 * Collections table — spec §4.9 (Screen 9).
 *
 * Rows are a hard 40px: `h-10` on the row plus `py-0` on every cell, one line
 * per cell, so nothing can stretch them (same contract as the product table).
 * Counts and timestamps use `font-mono` (Geist Mono).
 */

const TypeBadge = ({
  type,
  t,
}: {
  readonly type: Collection["type"];
  readonly t: (key: string) => string;
}): ReactNode => {
  const Icon = type === "smart" ? SparklesIcon : LayersIcon;

  return (
    <Badge variant="outline" className={TYPE_TONE[type]}>
      <Icon aria-hidden="true" className="size-3" />
      {t(`collections.type_${type}`)}
    </Badge>
  );
};

export interface CollectionsListProps {
  readonly collections: readonly Collection[];
  readonly canWrite: boolean;
  readonly loading?: boolean;
  readonly locale: Locale;
  readonly hasFilters: boolean;
  readonly t: (key: string) => string;
  readonly onEdit: (id: string) => void;
  readonly onDelete: (collection: Collection) => void;
  readonly onCreate: () => void;
  readonly onClearFilters: () => void;
}

export const CollectionsList = ({
  collections,
  canWrite,
  loading = false,
  locale,
  hasFilters,
  t,
  onEdit,
  onDelete,
  onCreate,
  onClearFilters,
}: CollectionsListProps): ReactNode => {
  if (loading) {
    return (
      <div className="flex flex-col gap-2" data-testid="collections-loading">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (collections.length === 0) {
    return (
      <Empty data-testid="collections-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderTreeIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {hasFilters
              ? t("collections.no_match_title")
              : t("collections.empty_title")}
          </EmptyTitle>
          <EmptyDescription>
            {hasFilters
              ? t("collections.no_match_body")
              : t("collections.empty_body")}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters ? (
          <Button
            variant="secondary"
            onClick={onClearFilters}
            data-testid="collections-clear-filters"
          >
            {t("collections.clear_filters")}
          </Button>
        ) : null}
        {!hasFilters && canWrite ? (
          <Button onClick={onCreate} data-testid="collections-empty-create">
            {t("collections.empty_cta")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="collections-table">
      <TableHeader>
        <TableRow className="h-9 hover:bg-transparent">
          <TableHead className="w-12" aria-label={t("collections.col_image")} />
          <TableHead>{t("collections.col_title")}</TableHead>
          <TableHead className="w-40">{t("collections.col_type")}</TableHead>
          <TableHead className="w-32 text-right">
            {t("collections.col_products")}
          </TableHead>
          <TableHead className="w-32">{t("collections.col_status")}</TableHead>
          <TableHead className="w-40">{t("collections.col_updated")}</TableHead>
          <TableHead
            className="w-12"
            aria-label={t("collections.col_actions")}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {collections.map((collection) => (
          <TableRow
            key={collection.id}
            className="h-10 py-0"
            data-testid={`collection-row-${collection.id}`}
          >
            <TableCell className="py-0">
              {collection.imageUrl ? (
                <img
                  src={collection.imageUrl}
                  alt=""
                  className="size-8 rounded-md border border-border/40 bg-muted object-cover"
                />
              ) : (
                <span className="flex size-8 items-center justify-center rounded-md border border-border/40 bg-muted">
                  <FolderTreeIcon
                    aria-hidden="true"
                    className="size-4 text-fg-secondary"
                  />
                </span>
              )}
            </TableCell>
            <TableCell className="py-0">
              <div className="flex flex-col leading-tight">
                <button
                  type="button"
                  onClick={() => onEdit(collection.id)}
                  className="truncate text-left text-sm font-semibold text-foreground hover:underline"
                >
                  {collection.title}
                </button>
                <span className="truncate font-mono text-xs text-fg-secondary">
                  /collections/{collection.slug}
                </span>
              </div>
            </TableCell>
            <TableCell className="py-0">
              <TypeBadge type={collection.type} t={t} />
            </TableCell>
            <TableCell className="py-0 text-right font-mono text-xs">
              {collection.productCount}
            </TableCell>
            <TableCell className="py-0">
              <Badge
                variant="outline"
                className={STATUS_TONE[statusOf(collection)]}
              >
                {t(`collections.status_${statusOf(collection)}`)}
              </Badge>
            </TableCell>
            <TableCell className="py-0 font-mono text-xs text-fg-secondary">
              {formatUpdatedAt(collection.updatedAt, locale)}
            </TableCell>
            <TableCell className="py-0">
              {canWrite ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={t("collections.col_actions")}
                        data-testid={`collection-actions-${collection.id}`}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem
                      onClick={() => onEdit(collection.id)}
                      data-testid={`collection-edit-${collection.id}`}
                    >
                      <PencilIcon aria-hidden="true" />
                      {t("collections.edit")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDelete(collection)}
                      data-testid={`collection-delete-${collection.id}`}
                    >
                      <Trash2Icon aria-hidden="true" />
                      {t("collections.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
