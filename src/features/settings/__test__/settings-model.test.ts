import { describe, expect, it } from "vitest";

import {
  EMPTY_RATE_DRAFT,
  EMPTY_TAX_DRAFT,
  percentHasTooManyDecimals,
  percentToRate,
  ratePayloadOf,
  rateToPercent,
  settingsErrorKey,
  taxPayloadOf,
  validateRateDraft,
  validateTaxDraft,
  VNPAY_IPN_PATH,
} from "../model";

describe("settings model — money units", () => {
  it("round-trips a percent through the fraction the API stores", () => {
    expect(percentToRate("8")).toBe(0.08);
    expect(percentToRate("10")).toBe(0.1);
    expect(percentToRate("8.33")).toBe(0.0833);
    expect(rateToPercent(0.0833)).toBe("8.33");
    expect(rateToPercent(0.1)).toBe("10");
  });

  it("refuses a third decimal instead of letting numeric(5,4) round it", () => {
    expect(percentHasTooManyDecimals("8.33")).toBe(false);
    expect(percentHasTooManyDecimals("8.333")).toBe(true);
    expect(
      validateTaxDraft({
        ...EMPTY_TAX_DRAFT,
        name: "VAT",
        ratePercent: "8.333",
      }),
    ).toBe("rate_precision");
  });
});

describe("settings model — tax", () => {
  it("asks for the first thing missing", () => {
    expect(validateTaxDraft(EMPTY_TAX_DRAFT)).toBe("name_required");
    expect(validateTaxDraft({ ...EMPTY_TAX_DRAFT, name: "VAT" })).toBe(
      "rate_invalid",
    );
    expect(
      validateTaxDraft({
        ...EMPTY_TAX_DRAFT,
        name: "VAT",
        country: "VNM",
        ratePercent: "8",
      }),
    ).toBe("country_invalid");
    expect(
      validateTaxDraft({ ...EMPTY_TAX_DRAFT, name: "VAT", ratePercent: "101" }),
    ).toBe("rate_range");
    expect(
      validateTaxDraft({ ...EMPTY_TAX_DRAFT, name: "VAT", ratePercent: "0" }),
    ).toBeNull();
  });

  it("sends the fraction, upper-cased country and null for an empty province", () => {
    expect(
      taxPayloadOf({
        ...EMPTY_TAX_DRAFT,
        name: "  VAT  ",
        country: "vn",
        province: "  ",
        ratePercent: "8.33",
        isInclusive: true,
      }),
    ).toEqual({
      name: "VAT",
      country: "VN",
      province: null,
      rate: 0.0833,
      isInclusive: true,
      isActive: true,
    });
  });
});

describe("settings model — shipping rates", () => {
  it("refuses a threshold on a flat rate, exactly like the procedure", () => {
    expect(
      validateRateDraft({ ...EMPTY_RATE_DRAFT, name: "Flat", price: "30000" }),
    ).toBeNull();
    expect(
      validateRateDraft({
        ...EMPTY_RATE_DRAFT,
        name: "Flat",
        type: "flat",
        price: "30000",
        minValue: "100",
      }),
    ).toBe("flat_has_threshold");
  });

  it("keeps min = max valid and rejects an inverted tier", () => {
    expect(
      validateRateDraft({
        name: "Tier",
        type: "price_based",
        price: "30000",
        minValue: "500",
        maxValue: "500",
      }),
    ).toBeNull();
    expect(
      validateRateDraft({
        name: "Tier",
        type: "price_based",
        price: "30000",
        minValue: "900",
        maxValue: "500",
      }),
    ).toBe("threshold_order");
    expect(
      validateRateDraft({
        name: "Tier",
        type: "weight_based",
        price: "-1",
        minValue: "",
        maxValue: "",
      }),
    ).toBe("price_invalid");
  });

  it("clears thresholds for a flat rate even if text is left in the inputs", () => {
    expect(
      ratePayloadOf({
        name: " Flat ",
        type: "flat",
        price: "30000",
        minValue: "100",
        maxValue: "200",
      }),
    ).toEqual({
      name: "Flat",
      type: "flat",
      price: 30000,
      minValue: null,
      maxValue: null,
    });
  });
});

describe("settings model — errors and the IPN path", () => {
  it("maps the three refusals this screen can produce", () => {
    expect(settingsErrorKey({ data: { code: "FORBIDDEN" } })).toBe(
      "settings.error_forbidden",
    );
    expect(settingsErrorKey({ data: { code: "NOT_FOUND" } })).toBe(
      "settings.error_not_found",
    );
    expect(settingsErrorKey({ data: { code: "UNPROCESSABLE_CONTENT" } })).toBe(
      "settings.error_invalid",
    );
    expect(settingsErrorKey("boom")).toBe("settings.error_generic");
  });

  it("prints the route the IPN file actually serves", () => {
    // The design spec printed `/api/vnpay/ipn` once; VNPay would have posted
    // into a 404 and no order would ever leave `pending`.
    expect(VNPAY_IPN_PATH).toBe("/api/payments/vnpay/ipn");
  });
});
