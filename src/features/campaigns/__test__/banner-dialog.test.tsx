import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BannerDialog } from "../components/banner-dialog";
import type { BannerDialogProps } from "../components/banner-dialog";
import type { BannerFormValues } from "../schema";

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
    />,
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

  it("refuses to save a desktop image that is not an http URL", async () => {
    const onSubmit = vi.fn();
    const dialog = renderDialog({ onSubmit });

    fireEvent.change(dialog.getByLabelText("campaigns.banner.desktop"), {
      target: { value: "/uploads/hero.png" },
    });
    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.banner.save" }),
    );

    expect(
      await dialog.findByText("campaigns.banner.url_invalid"),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows a rejected save instead of failing silently", () => {
    const dialog = renderDialog({
      submitError: "campaigns.form.invalid_datetime",
    });

    expect(dialog.getByRole("alert")).toHaveTextContent(
      "campaigns.form.invalid_datetime",
    );
  });

  it("uploads through the dropzone and writes the returned URL into the field", async () => {
    const onUploadImage = vi.fn(async () => "https://cdn.example.com/new.webp");
    const onSubmit = vi.fn();
    const dialog = renderDialog({ onUploadImage, onSubmit });

    // Two slots (desktop, mobile), desktop first.
    const inputs = dialog.getAllByLabelText("media.input");
    const file = new File(["x"], "hero.png", { type: "image/png" });

    fireEvent.change(inputs[0], { target: { files: [file] } });

    await waitFor(() => {
      expect(onUploadImage).toHaveBeenCalledWith(file);
    });

    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.banner.save" }),
    );

    await waitFor(() => {
      expect(onSubmit.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({
          desktopImageUrl: "https://cdn.example.com/new.webp",
        }),
      );
    });
  });

  it("says upload is not wired instead of showing a dead dropzone", () => {
    const dialog = renderDialog({ onUploadImage: undefined });

    expect(dialog.queryByLabelText("media.input")).toBeNull();
    expect(dialog.getByLabelText("campaigns.banner.desktop")).toBeTruthy();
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
