import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CampaignsPage } from "..";
import { CAMPAIGN_SEARCH_DEFAULTS } from "../schema";
import type { CampaignSearch } from "../schema";

const t = (key: string): string => key;

const search = (overrides: Partial<CampaignSearch> = {}): CampaignSearch => ({
  ...CAMPAIGN_SEARCH_DEFAULTS,
  ...overrides,
});

const baseProps = {
  locale: "vi",
  t,
  campaignDialog: {
    open: false,
    mode: "create" as const,
    initial: null,
    formKey: "new",
    detailState: "ready" as const,
    detailError: null,
    utmLocked: false,
    saving: false,
    submitError: null,
  },
  bannerDialog: {
    open: false,
    mode: "create" as const,
    initial: {
      title: "",
      placement: "home_hero" as const,
      campaignId: "",
      targetUrl: "",
      desktopImageUrl: "",
      mobileImageUrl: "",
      isActive: true,
      startsAt: "",
      endsAt: "",
    },
    formKey: "new-banner",
    saving: false,
    submitError: null,
  },
  onTabChange: vi.fn(),
  onSearchChange: vi.fn(),
  onStatusChange: vi.fn(),
  onSortChange: vi.fn(),
  onDeleteCampaign: vi.fn(),
  onDeleteBanner: vi.fn(),
  onReorderBanners: vi.fn(),
  onToggleActiveBanner: vi.fn(),
  onDismissToggleError: vi.fn(),
  onRetryCampaignDetail: vi.fn(),
  onOpenCreateCampaign: vi.fn(),
  onOpenEditCampaign: vi.fn(),
  onCampaignDialogChange: vi.fn(),
  onSubmitCampaign: vi.fn(),
  onOpenCreateBanner: vi.fn(),
  onOpenEditBanner: vi.fn(),
  onBannerDialogChange: vi.fn(),
  onSubmitBanner: vi.fn(),
};

/**
 * Debt 23: the banner switch is optimistic, so a refused toggle used to flip
 * back with no explanation — the control appeared to work and then undid
 * itself. The page now states why, next to the list it happened on.
 */

describe("CampaignsPage toggle feedback", () => {
  it("says nothing when no toggle failed", () => {
    render(
      <CampaignsPage
        {...baseProps}
        search={search({ tab: "banners" })}
        items={[]}
        banners={[]}
      />,
    );

    expect(screen.queryByTestId("banner-toggle-error")).toBeNull();
  });

  it("states the failure on the banners tab, where the switch lives", () => {
    render(
      <CampaignsPage
        {...baseProps}
        search={search({ tab: "banners" })}
        items={[]}
        banners={[]}
        toggleError="campaigns.toggle_failed"
      />,
    );

    const alert = screen.getByTestId("banner-toggle-error");

    expect(alert).toHaveTextContent("campaigns.toggle_failed");
    expect(alert).toHaveAttribute("data-tone", "error");
  });

  it("lets the user dismiss it, which resets the mutation error", async () => {
    const user = userEvent.setup();
    const onDismissToggleError = vi.fn();

    render(
      <CampaignsPage
        {...baseProps}
        onDismissToggleError={onDismissToggleError}
        search={search({ tab: "banners" })}
        items={[]}
        banners={[]}
        toggleError="campaigns.toggle_failed"
      />,
    );

    await user.click(screen.getByRole("button", { name: "campaigns.dismiss" }));

    expect(onDismissToggleError).toHaveBeenCalledTimes(1);
  });
});
