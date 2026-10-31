import type { ReactNode } from "react";

import { MoreHorizontalIcon, UsersIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import type { CustomerItem } from "@/orpc/schema/customer";

import { formatSpent, fullNameOf, initialsOf, tagPreviewOf } from "./model";

/**
 * Customer table — Screen 13 §4.13. Hard 40px rows (`h-10` row, `py-0` cells),
 * monospace for email/phone and the two numeric columns right-aligned on the
 * F-pattern axis.
 *
 * The Orders and Spent columns show **0** and **0 ₫** on purpose: the procedure
 * returns those values in the MVP because orders do not exist until Phase 7.
 * `formatSpent` still runs so the column is wired for the day the number is real.
 */

export interface CustomerListProps {
  readonly customers: readonly CustomerItem[];
  readonly locale: string;
  readonly loading?: boolean;
  /** True when a search or tag filter is applied, so "no results" can offer "clear". */
  readonly hasFilters?: boolean;
  readonly t: (key: string) => string;
  readonly onClearFilters?: () => void;
  /** Row menu (spec §4.13 col 8). The route owns navigation and the dialogs. */
  readonly onView?: (customer: CustomerItem) => void;
  readonly onAddAddress?: (customer: CustomerItem) => void;
  readonly onAddNote?: (customer: CustomerItem) => void;
}

const SKELETON_ROWS = 5;

export const CustomerList = ({
  customers,
  locale,
  loading = false,
  hasFilters = false,
  t,
  onClearFilters,
  onView,
  onAddAddress,
  onAddNote,
}: CustomerListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="customers-loading" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (customers.length === 0) {
    return (
      <Empty data-testid="customers-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {t(
              hasFilters
                ? "customers.no_results_title"
                : "customers.empty_title",
            )}
          </EmptyTitle>
          <EmptyDescription>
            {t(
              hasFilters ? "customers.no_results_body" : "customers.empty_body",
            )}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters}>
            {t("customers.clear_filters")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="customers-table">
      <TableHeader>
        <TableRow className="h-10 py-0">
          <TableHead className="py-0">{t("customers.col_name")}</TableHead>
          <TableHead className="py-0">{t("customers.col_email")}</TableHead>
          <TableHead className="py-0">{t("customers.col_phone")}</TableHead>
          <TableHead className="py-0">{t("customers.col_city")}</TableHead>
          <TableHead className="py-0">{t("customers.col_tags")}</TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("customers.col_orders")}
          </TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("customers.col_spent")}
          </TableHead>
          <TableHead className="w-10 py-0">
            <span className="sr-only">{t("customers.actions_for")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {customers.map((customer) => {
          const name = fullNameOf(customer);
          const tags = tagPreviewOf(customer.tags);

          return (
            <TableRow
              key={customer.id}
              data-testid="customer-row"
              className="h-10 py-0"
            >
              <TableCell className="py-0">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border/40 bg-muted text-xs font-semibold text-foreground"
                  >
                    {initialsOf(name)}
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {name === "" ? t("customers.unnamed") : name}
                  </span>
                </div>
              </TableCell>
              <TableCell className="py-0 font-mono text-xs text-muted-foreground">
                {customer.email ?? "—"}
              </TableCell>
              <TableCell className="py-0 font-mono text-xs text-foreground">
                {customer.phone ?? "—"}
              </TableCell>
              <TableCell className="max-w-[140px] truncate py-0 text-xs text-fg-secondary">
                {customer.defaultAddress?.city ?? "—"}
              </TableCell>
              <TableCell className="py-0">
                <div className="flex items-center gap-1">
                  {tags.visible.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="rounded border-border bg-muted px-1.5 py-0.5 text-xs font-normal text-fg-secondary"
                    >
                      {tag}
                    </Badge>
                  ))}
                  {tags.hidden > 0 ? (
                    <Badge
                      variant="outline"
                      className="rounded border-border bg-muted px-1.5 py-0.5 text-xs font-normal text-fg-secondary"
                    >
                      +{tags.hidden}
                    </Badge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="py-0 pr-4 text-right font-mono text-xs text-fg-secondary">
                {customer.totalOrders}
              </TableCell>
              <TableCell className="py-0 pr-4 text-right font-mono text-xs font-semibold text-foreground">
                {formatSpent(customer.totalSpent, locale)}
              </TableCell>
              <TableCell className="py-0">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("customers.actions_for")}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => onView?.(customer)}>
                      {t("customers.action_view")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAddAddress?.(customer)}>
                      {t("customers.action_add_address")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onAddNote?.(customer)}>
                      {t("customers.action_add_note")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
