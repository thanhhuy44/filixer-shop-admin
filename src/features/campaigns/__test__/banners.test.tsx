import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CampaignBanner } from "@/orpc/schema/campaign";

import { BannerPlacements } from "../banners";
import type { BannerPosition } from "../model";

const t = (key: string): string => key;

const banner = (overrides: Partial<CampaignBanner> = {}): CampaignBanner => ({
  id: "b1000000-0000-4000-8000-000000000001",
  campaignId: "c1000000-0000-4000-8000-000000000001",
  campaignUtm: null,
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
    onToggleActive?: (banner: CampaignBanner, isActive: boolean) => void;
  } = {},
): ReturnType<typeof render> =>
  render(
    <BannerPlacements
      banners={banners}
      t={t}
      onReorder={handlers.onReorder}
      onDelete={handlers.onDelete}
      onToggleActive={handlers.onToggleActive}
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

describe("BannerPlacements — one group per banner", () => {
  it("keeps an orphan out of its placement group", () => {
    // Deleting a campaign leaves its banners behind with campaign_id = null.
    // They belong to the orphan group only: rendering them twice lets two
    // groups write `position` for the same row from different bases.
    renderTab([
      banner({ title: "Normal", position: 0 }),
      banner({
        id: "b1000000-0000-4000-8000-000000000011",
        title: "Orphan 1",
        campaignId: null,
        position: 1,
      }),
      banner({
        id: "b1000000-0000-4000-8000-000000000012",
        title: "Orphan 2",
        campaignId: null,
        position: 2,
      }),
    ]);

    const hero = within(screen.getByTestId("banner-placement-home_hero"));
    const orphans = within(screen.getByTestId("banner-orphan-group"));

    expect(hero.getAllByTestId("banner-row")).toHaveLength(1);
    expect(hero.getByText("Normal")).toBeTruthy();
    expect(orphans.getAllByTestId("banner-row")).toHaveLength(2);
    expect(screen.getAllByTestId("banner-row")).toHaveLength(3);
  });

  it("never sends an attached banner in the orphan group's payload", () => {
    // Chief's proof for "the two groups no longer write `position` for the same
    // row": with both kinds in one placement, a swap inside the orphan group
    // must carry orphans only.
    const onReorder = vi.fn();

    renderTab(
      [
        banner({
          id: "b1000000-0000-4000-8000-000000000031",
          title: "Attached",
          position: 0,
        }),
        banner({
          id: "b1000000-0000-4000-8000-000000000032",
          title: "Orphan 1",
          campaignId: null,
          position: 1,
        }),
        banner({
          id: "b1000000-0000-4000-8000-000000000033",
          title: "Orphan 2",
          campaignId: null,
          position: 2,
        }),
      ],
      { onReorder },
    );

    const orphans = within(screen.getByTestId("banner-orphan-group"));
    fireEvent.click(orphans.getAllByTestId("banner-move-down")[0]);

    const payload = onReorder.mock.calls[0]?.[0] as BannerPosition[];

    expect(payload.map((entry) => entry.id)).toEqual([
      "b1000000-0000-4000-8000-000000000033",
      "b1000000-0000-4000-8000-000000000032",
    ]);
    expect(payload.map((entry) => entry.id)).not.toContain(
      "b1000000-0000-4000-8000-000000000031",
    );
  });

  it("renumbers from 0 inside a group that has no orphans left in it", () => {
    const onReorder = vi.fn();

    renderTab(
      [
        banner({
          id: "b1000000-0000-4000-8000-000000000021",
          title: "A",
          position: 3,
        }),
        banner({
          id: "b1000000-0000-4000-8000-000000000022",
          title: "B",
          position: 7,
        }),
        banner({
          id: "b1000000-0000-4000-8000-000000000023",
          title: "Orphan",
          campaignId: null,
          position: 9,
        }),
      ],
      { onReorder },
    );

    fireEvent.click(screen.getAllByTestId("banner-move-down")[0]);

    // Only the two attached banners belong to this group, so the payload is
    // two rows renumbered from 0 — the orphan keeps its own numbering.
    expect(onReorder).toHaveBeenCalledWith([
      { id: "b1000000-0000-4000-8000-000000000022", position: 0 },
      { id: "b1000000-0000-4000-8000-000000000021", position: 1 },
    ]);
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

  it("shows the tagged target URL from the campaignUtm the server sent", () => {
    // The field comes from `listBanners` (a join on campaign_id). The card must
    // not look the tag up anywhere else, or a campaign outside the current
    // page of `campaigns.list` would silently lose its UTM.
    renderTab([
      banner({
        id: "b1000000-0000-4000-8000-000000000041",
        campaignId: "c1000000-0000-4000-8000-000000000001",
        campaignUtm: "flash_sale",
        targetUrl: "/collections/summer?ref=fb#top",
      }),
    ]);

    expect(screen.getByTestId("banner-link")).toHaveTextContent(
      "/collections/summer?ref=fb&utm_source=shop_admin&utm_campaign=flash_sale#top",
    );
  });

  it("leaves the target untouched for a standalone banner", () => {
    renderTab([
      banner({
        campaignId: null,
        campaignUtm: null,
        targetUrl: "/collections/summer",
      }),
    ]);

    expect(screen.getByTestId("banner-link")).toHaveTextContent(
      "/collections/summer",
    );
    expect(screen.getByTestId("banner-link")).not.toHaveTextContent(
      "utm_campaign",
    );
  });

  it("does not tag a banner whose campaign has no UTM at all", () => {
    renderTab([
      banner({
        campaignId: "c1000000-0000-4000-8000-000000000002",
        campaignUtm: null,
        targetUrl: "/collections/summer",
      }),
    ]);

    const link = screen.getByTestId("banner-link");

    expect(link).toHaveTextContent("/collections/summer");
    expect(link).not.toHaveTextContent("utm_source");
  });

  it("shows a mobile thumbnail only when the banner has one", () => {
    const view = renderTab([banner({ mobileImageUrl: null })]);
    expect(screen.queryByTestId("banner-thumb-mobile")).toBeNull();
    view.unmount();

    renderTab([
      banner({ mobileImageUrl: "https://cdn.example.com/hero-mobile.webp" }),
    ]);

    expect(screen.getByTestId("banner-thumb-mobile")).toHaveAttribute(
      "src",
      "https://cdn.example.com/hero-mobile.webp",
    );
  });

  it("flips the switch through the handler instead of local state", () => {
    const onToggleActive = vi.fn();
    const row = banner({ title: "Hero" });

    renderTab([row], { onToggleActive });

    fireEvent.click(screen.getByTestId("banner-toggle"));

    expect(onToggleActive).toHaveBeenCalledWith(row, false);
  });

  it("locks only the switch whose request is in flight", () => {
    const first = banner({ id: "b1000000-0000-4000-8000-000000000051" });
    const second = banner({
      id: "b1000000-0000-4000-8000-000000000052",
      position: 1,
    });

    render(
      <BannerPlacements
        banners={[first, second]}
        t={t}
        onToggleActive={() => {}}
        pendingToggleId={first.id}
      />,
    );

    const switches = screen.getAllByTestId("banner-toggle");

    // Base UI's switch is a span with aria-disabled, not a native <button disabled>.
    expect(switches[0]?.getAttribute("aria-disabled")).toBe("true");
    expect(switches[1]?.getAttribute("aria-disabled")).toBeNull();
  });

  it("renders no switch when the screen cannot write", () => {
    renderTab([banner()]);

    expect(screen.queryByTestId("banner-toggle")).toBeNull();
  });
});
