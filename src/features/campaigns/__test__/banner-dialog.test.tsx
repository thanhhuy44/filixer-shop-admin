import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";

import { BannerDialog } from "../components/banner-dialog";
import type { BannerDialogProps } from "../components/banner-dialog";
import type { BannerFormValues } from "../schema";

vi.mock("@/hooks/use-media-upload", () => ({
  useMediaUpload: () => ({
    upload: async () => "https://cdn.example.com/uploaded.webp",
    storageConfigured: true,
    missingStorageKeys: [],
  }),
}));

vi.mock("@/hooks/use-media-library", () => ({
  useMediaLibrary: () => ({
    items: [],
    isLoading: false,
    isError: false,
    refetch: () => {},
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: () => {},
    deleteImage: () => {},
    isDeleting: false,
    deletingUrl: null,
    deleteFailure: null,
    clearDeleteFailure: () => {},
  }),
}));

const t = (key: string): string => key;

const campaigns = [
  {
    id: "c1000000-0000-4000-8000-000000000001",
    title: "Flash sale",
    status: "active" as const,
    startsAt: "2026-11-01T00:00:00.000Z",
    endsAt: null,
    budget: null,
    utmSource: "shop_admin",
    utmCampaign: "flash_sale",
    attributedOrders: 0,
    revenueGenerated: "0.00",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
  },
];

const initial: BannerFormValues = {
  title: "Hero",
  placement: "home_hero",
  campaignId: campaigns[0]?.id ?? "",
  targetUrl: "/collections/summer",
  desktopImageUrl: "https://cdn.example.com/hero.webp",
  mobileImageUrl: "https://cdn.example.com/hero-mobile.webp",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

const renderDialog = (
  overrides: Partial<BannerDialogProps> = {},
): ReturnType<typeof within> => {
  render(
    <LocaleProvider initialLocale="en">
      <BannerDialog
        open
        onOpenChange={() => {}}
        mode="edit"
        t={t}
        initial={initial}
        formKey="b1"
        campaigns={campaigns}
        onSubmit={() => {}}
        {...overrides}
      />
    </LocaleProvider>,
  );

  const dialogs = screen.getAllByTestId("banner-dialog");

  return within(dialogs[dialogs.length - 1]);
};

describe("BannerDialog", () => {
  it("previews the tagged URL of the selected campaign", () => {
    const dialog = renderDialog();

    expect(dialog.getByTestId("preview-target-url")).toHaveTextContent(
      "/collections/summer?utm_source=shop_admin&utm_campaign=flash_sale",
    );
  });

  it("previews the mobile asset when the viewport toggle is on mobile", () => {
    const dialog = renderDialog();

    expect(dialog.getByTestId("preview-image")).toHaveAttribute(
      "src",
      "https://cdn.example.com/hero.webp",
    );

    fireEvent.click(dialog.getByTestId("preview-mobile"));

    expect(dialog.getByTestId("preview-image")).toHaveAttribute(
      "src",
      "https://cdn.example.com/hero-mobile.webp",
    );
  });

  it("drops the UTM tags when the banner is standalone", () => {
    const dialog = renderDialog({
      initial: { ...initial, campaignId: "" },
    });

    expect(dialog.getByTestId("preview-target-url")).toHaveTextContent(
      "/collections/summer",
    );
    expect(dialog.getByTestId("preview-target-url")).not.toHaveTextContent(
      "utm_campaign",
    );
  });

  it("shows a rejected save instead of failing silently", () => {
    const dialog = renderDialog({
      submitError: "campaigns.form.invalid_datetime",
    });

    expect(dialog.getByRole("alert")).toHaveTextContent(
      "campaigns.form.invalid_datetime",
    );
  });

  it("uses the shared ImageSelect for both banner assets", () => {
    const dialog = renderDialog();

    expect(dialog.getAllByTestId("image-select-trigger")).toHaveLength(2);
    // The gallery uploader is no longer part of this dialog (M3).
    expect(dialog.queryByTestId("media-uploader")).toBeNull();
  });

  it("submits the banner once the form is valid", async () => {
    const onSubmit = vi.fn();
    const dialog = renderDialog({ onSubmit });

    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.banner.save" }),
    );

    await waitFor(() => {
      expect(onSubmit.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ title: "Hero", placement: "home_hero" }),
      );
    });
  });
});
