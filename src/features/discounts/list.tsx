import type { ReactNode } from "react";

import { MoreHorizontalIcon, TicketPercentIcon } from "lucide-react";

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
import type { DiscountItem } from "@/orpc/schema/discount";
import { discountStatusOf } from "@/orpc/schema/discount";

import {
  formatDiscountValue,
  formatMinRequirement,
  formatUsed,
  formatWindow,
  isExhausted,
  STATUS_TONE,
  statusLabelKey,
} from "./model";

/**
 * Discount catalog table — Screen 15 §4.15. Hard 40px rows (`h-10` row,
 * `py-0` cells), the voucher code in monospace uppercase, the usage column
 * right-aligned on the F-pattern axis.
 *
 * The status badge is computed here with `discountStatusOf` on every render
 * rather than read from the payload's `status`: the server answered for the
 * moment of the request, and a tab left open past `end_date` must not keep
 * saying "Active". Same helper the server validates with — one definition.
 *
 * No row menu yet: view/edit need the editor route (next slice), and an action
 * that goes nowhere is the dead-UI class this project keeps removing.
 */

export interface DiscountListProps {
  readonly items: readonly DiscountItem[];
  readonly locale: string;
  readonly loading?: boolean;
  readonly hasFilters?: boolean;
  readonly now?: Date;
  readonly t: (key: string) => string;
  readonly onClearFilters?: () => void;
  /** Row menu. `onClick`, not `onSelect`: Base UI 1.9.0 has no `onSelect`. */
  readonly onView?: (item: DiscountItem) => void;
}

const SKELETON_ROWS = 5;

export const DiscountList = ({
  items,
  locale,
  loading = false,
  hasFilters = false,
  now,
  t,
  onClearFilters,
  onView,
}: DiscountListProps): ReactNode => {
  if (loading) {
    return (
      <div data-testid="discounts-loading" className="flex flex-col gap-2 p-4">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <Empty data-testid="discounts-empty">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TicketPercentIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            {t(
              hasFilters
                ? "discounts.no_results_title"
                : "discounts.empty_title",
            )}
          </EmptyTitle>
          <EmptyDescription>
            {t(
              hasFilters ? "discounts.no_results_body" : "discounts.empty_body",
            )}
          </EmptyDescription>
        </EmptyHeader>
        {hasFilters && onClearFilters ? (
          <Button variant="outline" onClick={onClearFilters}>
            {t("discounts.clear_filters")}
          </Button>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table data-testid="discounts-table">
      <TableHeader>
        <TableRow className="h-10 py-0">
          <TableHead className="py-0">{t("discounts.col_code")}</TableHead>
          <TableHead className="py-0">{t("discounts.col_type")}</TableHead>
          <TableHead className="py-0">{t("discounts.col_min")}</TableHead>
          <TableHead className="py-0">{t("discounts.col_window")}</TableHead>
          <TableHead className="py-0">{t("discounts.col_status")}</TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("discounts.col_used")}
          </TableHead>
          <TableHead className="w-10 py-0">
            <span className="sr-only">{t("discounts.actions_for")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const status = discountStatusOf(item, now);
          const exhausted = isExhausted(item);

          return (
            <TableRow
              key={item.id}
              data-testid="discount-row"
              className="h-10 py-0"
            >
              <TableCell className="py-0">
                <div className="flex flex-col">
                  <span
                    data-testid="discount-code"
                    className="w-fit rounded border border-border/60 bg-muted px-2 py-0.5 font-mono text-xs font-bold uppercase text-foreground"
                  >
                    {item.code}
                  </span>
                  <span className="truncate text-xs text-fg-secondary">
                    {item.title}
                  </span>
                </div>
              </TableCell>
              <TableCell className="py-0 font-mono text-xs text-foreground">
                {formatDiscountValue(
                  item,
                  locale,
                  t("discounts.value_free_shipping"),
                )}
              </TableCell>
              <TableCell className="py-0 text-xs text-fg-secondary">
                {formatMinRequirement(item, locale, {
                  none: t("discounts.min_none"),
                  amount: (value) => `${t("discounts.min_amount")} ${value}`,
                })}
              </TableCell>
              <TableCell className="py-0 font-mono text-xs text-fg-secondary">
                {formatWindow(item, locale, t("discounts.window_from"))}
              </TableCell>
              <TableCell className="py-0">
                <Badge
                  data-testid="discount-status"
                  className={`rounded px-1.5 py-0.5 text-xs font-normal ${STATUS_TONE[status]}`}
                >
                  {t(statusLabelKey(status))}
                </Badge>
              </TableCell>
              <TableCell
                data-testid="discount-used"
                className={`py-0 pr-4 text-right font-mono text-xs ${
                  exhausted
                    ? "font-semibold text-destructive"
                    : "text-foreground"
                }`}
              >
                {formatUsed(item, t("discounts.unlimited"))}
              </TableCell>
              <TableCell className="py-0">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("discounts.actions_for")}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => onView?.(item)}>
                      {t("discounts.action_edit")}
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
