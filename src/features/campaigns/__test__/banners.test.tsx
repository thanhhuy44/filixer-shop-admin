import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CampaignBanner } from "@/orpc/schema/campaign";

import { BannerPlacements } from "../banners";
import type { BannerPosition } from "../model";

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
  handlers: {
    onReorder?: (items: readonly BannerPosition[]) => void;
    onDelete?: (banner: CampaignBanner) => void;
  } = {},
): ReturnType<typeof render> =>
  render(
    <BannerPlacements
      banners={banners}
      t={t}
      onReorder={handlers.onReorder}
      onDelete={handlers.onDelete}
    />,
  );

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

  it("orders a group by the server's position, not by array order", () => {
    renderTab([
      banner({ title: "Second", position: 1 }),
      banner({
        id: "b1000000-0000-4000-8000-000000000002",
        title: "First",
        position: 0,
      }),
    ]);

    const titles = within(screen.getByTestId("banner-placement-home_hero-list"))
      .getAllByText(/First|Second/)
      .map((node) => node.textContent);

    expect(titles).toEqual(["First", "Second"]);
  });

  it("disables moving the first row up and the last row down", () => {
    renderTab(
      [
        banner({ title: "Top", position: 0 }),
        banner({
          id: "b1000000-0000-4000-8000-000000000002",
          title: "Bottom",
          position: 1,
        }),
      ],
      { onReorder: () => {} },
    );

    const ups = screen.getAllByTestId("banner-move-up");
    const downs = screen.getAllByTestId("banner-move-down");

    expect(ups[0]?.hasAttribute("disabled")).toBe(true);
    expect(ups[1]?.hasAttribute("disabled")).toBe(false);
    expect(downs[0]?.hasAttribute("disabled")).toBe(false);
    expect(downs[1]?.hasAttribute("disabled")).toBe(true);
  });

  it("sends the whole group back with positions renumbered after a swap", () => {
    const onReorder = vi.fn();

    renderTab(
      [
        banner({
          id: "b1000000-0000-4000-8000-000000000001",
          title: "A",
          position: 0,
        }),
        banner({
          id: "b1000000-0000-4000-8000-000000000002",
          title: "B",
          position: 1,
        }),
      ],
      { onReorder },
    );

    fireEvent.click(screen.getAllByTestId("banner-move-down")[0]);

    expect(onReorder).toHaveBeenCalledWith([
      { id: "b1000000-0000-4000-8000-000000000002", position: 0 },
      { id: "b1000000-0000-4000-8000-000000000001", position: 1 },
    ]);
  });

  it("passes the banner that was clicked to the delete handler", () => {
    const onDelete = vi.fn();
    const target = banner({
      id: "b1000000-0000-4000-8000-000000000009",
      title: "Summer strip",
      placement: "category_top",
    });

    renderTab([target], { onDelete });

    fireEvent.click(
      within(screen.getByTestId("banner-placement-category_top")).getByTestId(
        "banner-delete",
      ),
    );

    expect(onDelete).toHaveBeenCalledWith(target);
  });

  it("renders no action buttons when the screen gives it nothing to do", () => {
    renderTab([banner()]);

    expect(screen.queryByTestId("banner-delete")).toBeNull();
    expect(screen.queryByTestId("banner-move-up")).toBeNull();
  });
});

describe("BannerPlacements — orphan actions", () => {
  it("reorders and deletes an orphan banner like any other", () => {
    const onReorder = vi.fn();
    const onDelete = vi.fn();
    const first = banner({
      id: "b1000000-0000-4000-8000-00000000000a",
      title: "Orphan A",
      campaignId: null,
      position: 0,
    });
    const second = banner({
      id: "b1000000-0000-4000-8000-00000000000b",
      title: "Orphan B",
      campaignId: null,
      position: 1,
    });

    renderTab([first, second], { onReorder, onDelete });

    const group = within(screen.getByTestId("banner-orphan-group"));

    fireEvent.click(group.getAllByTestId("banner-move-down")[0]);
    expect(onReorder).toHaveBeenCalledWith([
      { id: second.id, position: 0 },
      { id: first.id, position: 1 },
    ]);

    fireEvent.click(group.getAllByTestId("banner-delete")[1]);
    expect(onDelete).toHaveBeenCalledWith(second);
  });
});
