import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CampaignListItem } from "@/orpc/schema/campaign";

import { CampaignList } from "../list";

const t = (key: string): string => key;

const campaign = (
  overrides: Partial<CampaignListItem> = {},
): CampaignListItem => ({
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  title: "Flash sale 11.11",
  status: "active",
  startsAt: "2026-11-01T00:00:00.000Z",
  endsAt: "2026-11-12T00:00:00.000Z",
  budget: "5000000.00",
  utmSource: "shop_admin",
  utmCampaign: "flash_sale",
  attributedOrders: 12,
  revenueGenerated: "4500000.00",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

const renderList = (
  items: readonly CampaignListItem[],
  onDelete?: (campaign: CampaignListItem) => void,
): ReturnType<typeof render> =>
  render(<CampaignList items={items} locale="vi" t={t} onDelete={onDelete} />);

describe("CampaignList", () => {
  it("renders the six spec columns in order", () => {
    renderList([campaign()]);

    const headers = within(screen.getByTestId("campaigns-table"))
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent);

    expect(headers).toEqual([
      "campaigns.col_title",
      "campaigns.col_status",
      "campaigns.col_schedule",
      "campaigns.col_budget",
      "campaigns.col_orders",
      "campaigns.col_revenue",
    ]);
  });

  it("shows the server's attribution numbers instead of recomputing them", () => {
    // Two rows, each with its own server count. A UI that counted rows
    // (`items.length`) would print "2" twice, so these asserts cannot pass on
    // a coincidence of a shared substring: each cell is read on its own.
    renderList([
      campaign({ attributedOrders: 12, revenueGenerated: "4500000.00" }),
      campaign({
        id: "9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a",
        attributedOrders: 3,
        revenueGenerated: "0.00",
      }),
    ]);

    const orders = screen.getAllByTestId("campaign-orders");
    const revenue = screen.getAllByTestId("campaign-revenue");

    expect(orders.map((cell) => cell.textContent)).toEqual(["12", "3"]);
    expect(revenue.map((cell) => cell.textContent)).toEqual([
      "4.500.000 ₫",
      "0 ₫",
    ]);
  });

  it("prints zero for a campaign with no attributed orders", () => {
    renderList([campaign({ attributedOrders: 0, revenueGenerated: "0.00" })]);

    expect(screen.getByTestId("campaign-orders")).toHaveTextContent(/^0$/);
    expect(screen.getByTestId("campaign-revenue")).toHaveTextContent("0 ₫");
  });

  it("passes the row that was clicked to the delete handler", () => {
    const onDelete = vi.fn();
    const row = campaign({ title: "Flash sale 11.11" });

    renderList([row], onDelete);
    fireEvent.click(screen.getByTestId("campaign-delete"));

    expect(onDelete).toHaveBeenCalledWith(row);
  });

  it("renders no delete button when the screen cannot delete yet", () => {
    renderList([campaign()]);

    expect(screen.queryByTestId("campaign-delete")).toBeNull();
  });

  it("badges each of the four statuses", () => {
    for (const status of ["draft", "scheduled", "active", "ended"] as const) {
      const view = renderList([campaign({ status })]);

      expect(screen.getByTestId(`campaign-status-${status}`)).toHaveTextContent(
        `campaigns.status.${status}`,
      );
      view.unmount();
    }
  });

  it("says a draft campaign is a draft rather than leaving the badge unstyled", () => {
    renderList([campaign({ status: "draft" })]);

    expect(screen.getByTestId("campaign-status-draft")).toHaveClass("bg-muted");
  });

  it("shows an open-ended schedule when the campaign has no end date", () => {
    renderList([campaign({ endsAt: null })]);

    expect(screen.getByTestId("campaign-row")).toHaveTextContent(
      "campaigns.open_ended",
    );
  });

  it("distinguishes an empty directory from an empty search result", () => {
    const empty = render(
      <CampaignList items={[]} locale="vi" t={t} hasFilters={false} />,
    );
    expect(screen.getByTestId("campaigns-empty")).toHaveTextContent(
      "campaigns.empty_title",
    );
    empty.unmount();

    render(<CampaignList items={[]} locale="vi" t={t} hasFilters />);
    expect(screen.getByTestId("campaigns-empty")).toHaveTextContent(
      "campaigns.no_results_title",
    );
  });
});
