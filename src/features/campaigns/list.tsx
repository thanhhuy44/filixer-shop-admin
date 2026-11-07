import type { ReactNode } from "react";

import { PencilIcon, Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  /**
   * Delete is the only row action TASK-9.3 can make work: editing needs the
   * dialog that TASK-9.4 brings. The column renders only when the handler is
   * passed, so no screen shows a button that cannot do anything.
   */
  readonly onDelete?: (campaign: CampaignListItem) => void;
  readonly onEdit?: (campaign: CampaignListItem) => void;
}

export const CampaignList = ({
  items,
  locale,
  t,
  loading = false,
  hasFilters = false,
  onDelete,
  onEdit,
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
          {onDelete || onEdit ? (
            <TableHead className="w-20 py-0">
              <span className="sr-only">{t("campaigns.action_delete")}</span>
            </TableHead>
          ) : null}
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
            {onDelete || onEdit ? (
              <TableCell className="py-0 text-right">
                {onEdit ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${t("campaigns.banner.edit")} — ${campaign.title}`}
                    data-testid="campaign-edit"
                    onClick={() => onEdit(campaign)}
                  >
                    <PencilIcon aria-hidden="true" />
                  </Button>
                ) : null}
                {onDelete ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${t("campaigns.action_delete")} — ${campaign.title}`}
                    data-testid="campaign-delete"
                    onClick={() => onDelete(campaign)}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                ) : null}
              </TableCell>
            ) : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
