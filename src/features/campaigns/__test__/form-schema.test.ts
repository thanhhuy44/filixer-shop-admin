import { describe, expect, it } from "vitest";

import {
  bannerFormToInput,
  campaignFormToInput,
  campaignToFormValues,
  toDateTimeLocal,
} from "../model";
import { bannerFormSchema, campaignFormSchema } from "../schema";

const campaignValues = {
  title: "Flash sale 11.11",
  description: "",
  status: "draft" as const,
  utmCampaign: "flash_sale",
  budget: "5000000",
  startsAt: "2026-11-01T09:00",
  endsAt: "2026-11-12T23:59",
};

const bannerValues = {
  title: "Mid-autumn hero",
  placement: "home_hero" as const,
  campaignId: "",
  targetUrl: "/collections/mid-autumn",
  desktopImageUrl: "https://cdn.example.com/hero.webp",
  mobileImageUrl: "",
  isActive: true,
  startsAt: "",
  endsAt: "",
};

describe("campaignFormSchema", () => {
  it("accepts a filled form", () => {
    expect(campaignFormSchema.safeParse(campaignValues).success).toBe(true);
  });

  it("requires a title", () => {
    expect(
      campaignFormSchema.safeParse({ ...campaignValues, title: "  " }).success,
    ).toBe(false);
  });

  it("rejects amounts a cash field cannot hold", () => {
    // `1e5` and `-5` would reach the server as numbers the money column is not
    // meant to receive; the pattern keeps the field to plain decimals.
    for (const budget of ["1e5", "-5", "12.345", "abc"]) {
      expect(
        campaignFormSchema.safeParse({ ...campaignValues, budget }).success,
      ).toBe(false);
    }
    for (const budget of ["", "0", "12.34", "1500000"]) {
      expect(
        campaignFormSchema.safeParse({ ...campaignValues, budget }).success,
      ).toBe(true);
    }
  });

  it("blocks an end that precedes the start, and allows an open end", () => {
    const inverted = campaignFormSchema.safeParse({
      ...campaignValues,
      endsAt: "2026-10-31T09:00",
    });

    expect(inverted.success).toBe(false);
    expect(
      campaignFormSchema.safeParse({ ...campaignValues, endsAt: "" }).success,
    ).toBe(true);
  });
});

describe("bannerFormSchema", () => {
  it("accepts a relative target with an absolute image", () => {
    expect(bannerFormSchema.safeParse(bannerValues).success).toBe(true);
  });

  it("requires an http(s) image because the contract does", () => {
    // `CreateBannerInputSchema` uses `z.url()`, so a relative asset path would
    // be a 422 the user could have been told about locally.
    expect(
      bannerFormSchema.safeParse({
        ...bannerValues,
        desktopImageUrl: "/uploads/hero.png",
      }).success,
    ).toBe(false);
  });

  it("treats an empty mobile image as unset but validates a filled one", () => {
    expect(
      bannerFormSchema.safeParse({ ...bannerValues, mobileImageUrl: "" })
        .success,
    ).toBe(true);
    expect(
      bannerFormSchema.safeParse({ ...bannerValues, mobileImageUrl: "nope" })
        .success,
    ).toBe(false);
  });
});

describe("form converters", () => {
  it("maps empty optional fields to null, not to zero or to an empty string", () => {
    const input = campaignFormToInput({
      ...campaignValues,
      description: "",
      utmCampaign: "",
      budget: "",
      endsAt: "",
    });

    expect(input).toMatchObject({
      description: null,
      utmCampaign: null,
      budget: null,
      endsAt: null,
    });
    expect(input.startsAt).toBeInstanceOf(Date);
  });

  it("keeps the money exact when it is filled", () => {
    expect(campaignFormToInput(campaignValues).budget).toBe(5_000_000);
  });

  it("prefills the form from a row and back without drifting", () => {
    const row = {
      id: "c1000000-0000-4000-8000-000000000001",
      title: "Flash sale",
      status: "active" as const,
      startsAt: "2026-11-01T02:30:00.000Z",
      endsAt: null,
      budget: "5000000.00",
      utmSource: "shop_admin",
      utmCampaign: "flash_sale",
      attributedOrders: 3,
      revenueGenerated: "350000.00",
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    };

    const values = campaignToFormValues(row);

    expect(values).toMatchObject({
      title: "Flash sale",
      status: "active",
      utmCampaign: "flash_sale",
      budget: "5000000",
      endsAt: "",
    });
    expect(new Date(values.startsAt).getTime()).toBe(
      new Date(row.startsAt).getTime(),
    );
  });

  it("builds a banner input with the standalone option as null", () => {
    const input = bannerFormToInput({ ...bannerValues }, 2);

    expect(input).toMatchObject({
      campaignId: null,
      mobileImageUrl: null,
      position: 2,
      isActive: true,
      startsAt: null,
      endsAt: null,
    });
    expect(input.desktopImageUrl).toBe("https://cdn.example.com/hero.webp");
  });

  it("returns an empty field for a value it cannot read", () => {
    expect(toDateTimeLocal("not-a-date")).toBe("");
    expect(toDateTimeLocal(null)).toBe("");
    expect(toDateTimeLocal(undefined)).toBe("");
  });
});
