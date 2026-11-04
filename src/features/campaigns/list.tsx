import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CampaignListItem } from "@/orpc/schema/campaign";

import {
  formatBudget,
  formatDateRange,
  formatOrders,
  formatRevenue,
  STATUS_TONE,
  statusLabelKey,
} from "./model";

/**
 * Campaign directory table — §4.7, six columns in the spec's order: title, status,
 * date range, budget, attributed orders, revenue.
 *
 * The last two are **server numbers** (`attributedOrders`, `revenueGenerated`):
 * the component formats them and nothing else, so an attribution bug cannot be
 * hidden by the UI recomputing from a list of orders it does not have.
 *
 * Status uses four badges, not three: the contract carries `draft` and a draft
 * campaign without a badge would read as unstyled rather than "not started".
 */

export interface CampaignListProps {
  readonly items: readonly CampaignListItem[];
  readonly locale: string;
  readonly t: (key: string) => string;
  readonly loading?: boolean;
  readonly hasFilters?: boolean;
}

export const CampaignList = ({
  items,
  locale,
  t,
  loading = false,
  hasFilters = false,
}: CampaignListProps): ReactNode => {
  if (items.length === 0) {
    return (
      <div
        data-testid="campaigns-empty"
        className="flex flex-col items-start gap-1 p-6"
      >
        <span className="text-sm font-medium text-foreground">
          {hasFilters
            ? t("campaigns.no_results_title")
            : t("campaigns.empty_title")}
        </span>
        <span className="text-sm text-fg-secondary">
          {hasFilters
            ? t("campaigns.no_results_body")
            : t("campaigns.empty_body")}
        </span>
      </div>
    );
  }

  return (
    <Table data-testid="campaigns-table">
      <TableHeader>
        <TableRow className="h-10 py-0">
          <TableHead className="py-0">{t("campaigns.col_title")}</TableHead>
          <TableHead className="py-0">{t("campaigns.col_status")}</TableHead>
          <TableHead className="py-0">{t("campaigns.col_schedule")}</TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("campaigns.col_budget")}
          </TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("campaigns.col_orders")}
          </TableHead>
          <TableHead className="py-0 pr-4 text-right">
            {t("campaigns.col_revenue")}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((campaign) => (
          <TableRow
            key={campaign.id}
            data-testid="campaign-row"
            className="h-10 py-0"
            aria-busy={loading}
          >
            <TableCell className="py-0">
              <div className="flex flex-col leading-tight">
                <span className="truncate text-sm text-foreground">
                  {campaign.title}
                </span>
                {campaign.utmCampaign ? (
                  <span className="truncate font-mono text-xs text-fg-secondary">
                    {campaign.utmCampaign}
                  </span>
                ) : null}
              </div>
            </TableCell>
            <TableCell className="py-0">
              <Badge
                data-testid={`campaign-status-${campaign.status}`}
                className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_TONE[campaign.status]}`}
              >
                {t(statusLabelKey(campaign.status))}
              </Badge>
            </TableCell>
            <TableCell className="py-0 font-mono text-xs text-fg-secondary">
              {formatDateRange(
                campaign.startsAt,
                campaign.endsAt,
                locale,
                t("campaigns.open_ended"),
              )}
            </TableCell>
            <TableCell className="py-0 pr-4 text-right font-mono text-xs">
              {formatBudget(campaign.budget, locale)}
            </TableCell>
            <TableCell
              className="py-0 pr-4 text-right font-mono text-xs"
              data-testid="campaign-orders"
            >
              {formatOrders(campaign.attributedOrders, locale)}
            </TableCell>
            <TableCell
              className="py-0 pr-4 text-right font-mono text-xs font-semibold"
              data-testid="campaign-revenue"
            >
              {formatRevenue(campaign.revenueGenerated, locale)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
