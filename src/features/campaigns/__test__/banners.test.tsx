import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CampaignBanner } from "@/orpc/schema/campaign";

import { BannerPlacements } from "../banners";

const t = (key: string): string => key;

const banner = (overrides: Partial<CampaignBanner> = {}): CampaignBanner => ({
  id: "b1000000-0000-4000-8000-000000000001",
  campaignId: "c1000000-0000-4000-8000-000000000001",
  title: "Mid-autumn hero",
  desktopImageUrl: "https://cdn.example.com/hero-desktop.webp",
  mobileImageUrl: "https://cdn.example.com/hero-mobile.webp",
  targetUrl: "/collections/mid-autumn",
  placement: "home_hero",
  position: 0,
  isActive: true,
  startsAt: null,
  endsAt: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

const renderTab = (
  banners: readonly CampaignBanner[],
): ReturnType<typeof render> =>
  render(<BannerPlacements banners={banners} t={t} />);

describe("BannerPlacements", () => {
  it("always shows the three placements the enum allows, never a fourth", () => {
    renderTab([]);

    expect(screen.getByTestId("banner-placement-home_hero")).toBeTruthy();
    expect(screen.getByTestId("banner-placement-category_top")).toBeTruthy();
    expect(screen.getByTestId("banner-placement-cart_drawer")).toBeTruthy();
  });

  it("puts a banner in its own placement only", () => {
    renderTab([banner({ title: "Category strip", placement: "category_top" })]);

    expect(
      within(screen.getByTestId("banner-placement-category_top")).getByText(
        "Category strip",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("banner-placement-home_hero")).queryByText(
        "Category strip",
      ),
    ).toBeNull();
  });

  it("says a placement is empty instead of rendering a blank card", () => {
    renderTab([banner()]);

    expect(
      screen.getByTestId("banner-placement-cart_drawer-empty"),
    ).toHaveTextContent("campaigns.banner_empty");
    expect(screen.queryByTestId("banner-placement-home_hero-empty")).toBeNull();
  });

  it("marks an inactive banner so it is not mistaken for a live one", () => {
    renderTab([banner({ isActive: false })]);

    const list = screen.getByTestId("banner-placement-home_hero-list");

    expect(list).toHaveTextContent("campaigns.banner_inactive");
  });

  it("keeps orphan banners visible under their own group", () => {
    // `campaign_banners.campaign_id` is `on delete set null`: deleting a
    // campaign must not make its banners disappear from the screen.
    renderTab([
      banner({ title: "Still running", campaignId: null }),
      banner({
        id: "b1000000-0000-4000-8000-000000000002",
        title: "Attached to a campaign",
        placement: "cart_drawer",
      }),
    ]);

    const orphans = screen.getByTestId("banner-orphan-group");

    expect(within(orphans).getByText("Still running")).toBeTruthy();
    expect(within(orphans).queryByText("Attached to a campaign")).toBeNull();
  });

  it("hides the orphan group when nothing is orphaned", () => {
    renderTab([banner()]);

    expect(screen.queryByTestId("banner-orphan-group")).toBeNull();
  });
});
