import { describe, expect, it } from "vitest";

import type { DiscountItem } from "@/orpc/schema/discount";

import {
  discountErrorKey,
  draftFromDiscount,
  draftStatus,
  emptyDiscountDraft,
  generateCode,
  isDiscountDraftDirty,
  summaryOf,
  toIsoFromLocal,
  toLocalInputValue,
  toMutationInput,
  validateDiscountDraft,
} from "../editor-model";

const t = (key: string): string => key;

const item: DiscountItem = {
  id: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
  title: "Flash sale",
  code: "FLASH20",
  isAutomatic: false,
  type: "percentage",
  value: "20",
  appliesTo: "all_products",
  targetIds: [],
  minRequirementType: "none",
  minRequirementValue: null,
  usageLimitTotal: null,
  usageLimitPerCustomer: null,
  isActive: true,
  status: "active",
  timesUsed: 0,
  startDate: "2026-11-01T00:00:00.000Z",
  endDate: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

const filled = () => ({
  ...emptyDiscountDraft(new Date("2026-11-01T00:00:00.000Z")),
  title: "Flash sale",
  code: "flash20",
  value: "20",
});

describe("discount editor model", () => {
  it("round-trips a datetime-local value through ISO without shifting it", () => {
    // The operator types local wall time; the procedure takes an instant. This
    // is the conversion that a timezone bug would break.
    const local = toLocalInputValue("2026-11-01T00:00:00.000Z");
    expect(toIsoFromLocal(local)).toBe(new Date(local).toISOString());
    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it("requires the fields the procedure requires", () => {
    const errors = validateDiscountDraft(emptyDiscountDraft());

    expect(errors.title).toBe("discounts.error_title_required");
    expect(errors.code).toBe("discounts.error_code_short");
    expect(errors.value).toBe("discounts.error_value_positive");
  });

  it("caps a percentage at 100 and rejects a zero amount", () => {
    expect(validateDiscountDraft({ ...filled(), value: "101" }).value).toBe(
      "discounts.error_percentage_max",
    );
    expect(validateDiscountDraft({ ...filled(), value: "0" }).value).toBe(
      "discounts.error_value_positive",
    );
    // A free-shipping code has no value at all.
    expect(
      validateDiscountDraft({ ...filled(), type: "free_shipping", value: "" })
        .value,
    ).toBeUndefined();
  });

  it("rejects a code with characters the procedure refuses", () => {
    expect(validateDiscountDraft({ ...filled(), code: "AB CD" }).code).toBe(
      "discounts.error_code_charset",
    );
    expect(validateDiscountDraft({ ...filled(), code: "AB" }).code).toBe(
      "discounts.error_code_short",
    );
  });

  it("only validates the minimum and the limits when they are switched on", () => {
    expect(validateDiscountDraft(filled()).minRequirementValue).toBeUndefined();

    expect(
      validateDiscountDraft({
        ...filled(),
        minRequirementType: "minimum_amount",
      }).minRequirementValue,
    ).toBe("discounts.error_min_positive");

    expect(
      validateDiscountDraft({ ...filled(), limitTotal: true }).usageLimitTotal,
    ).toBe("discounts.error_limit_positive");
  });

  it("requires an end after the start, and only when the end is on", () => {
    const base = { ...filled(), startDate: "2026-11-05T10:00" };

    expect(validateDiscountDraft(base).endDate).toBeUndefined();
    expect(
      validateDiscountDraft({
        ...base,
        hasEndDate: true,
        endDate: "2026-11-04T10:00",
      }).endDate,
    ).toBe("discounts.error_end_after_start");
    expect(
      validateDiscountDraft({
        ...base,
        hasEndDate: true,
        endDate: "2026-11-06T10:00",
      }).endDate,
    ).toBeUndefined();
  });

  it("refuses a scoped discount with no targets", () => {
    // The picker is slice 3; until it exists a scoped draft has no targets, and
    // saving it would apply the code to the whole store by accident.
    expect(
      validateDiscountDraft({ ...filled(), appliesTo: "specific_products" })
        .appliesTo,
    ).toBe("discounts.error_scope_needs_targets");

    expect(
      validateDiscountDraft({
        ...filled(),
        appliesTo: "specific_products",
        targetIds: ["p1"],
      }).appliesTo,
    ).toBeUndefined();

    expect(validateDiscountDraft(filled()).appliesTo).toBeUndefined();
  });

  it("builds the payload the procedure takes", () => {
    const payload = toMutationInput({
      ...filled(),
      appliesTo: "specific_collections",
      targetIds: ["c1"],
      minRequirementType: "minimum_amount",
      minRequirementValue: "200000",
      limitTotal: true,
      usageLimitTotal: "100",
      limitPerCustomer: true,
      usageLimitPerCustomer: "1",
      hasEndDate: true,
      startDate: "2026-11-01T00:00",
      endDate: "2026-11-30T23:59",
    });

    expect(payload).toMatchObject({
      title: "Flash sale",
      // Upper-cased for display; uniqueness is on `lower(code)`.
      code: "FLASH20",
      type: "percentage",
      value: 20,
      appliesTo: "specific_collections",
      targetIds: ["c1"],
      minRequirementType: "minimum_amount",
      minRequirementValue: 200000,
      usageLimitTotal: 100,
      usageLimitPerCustomer: 1,
      isActive: true,
    });
    expect(payload.endDate).toBe(new Date("2026-11-30T23:59").toISOString());
  });

  it("sends nulls for the limits that are switched off", () => {
    const payload = toMutationInput(filled());

    expect(payload.usageLimitTotal).toBeNull();
    expect(payload.usageLimitPerCustomer).toBeNull();
    expect(payload.endDate).toBeNull();
  });

  it("tracks dirtiness field by field", () => {
    const saved = filled();

    expect(isDiscountDraftDirty(saved, saved)).toBe(false);
    expect(isDiscountDraftDirty({ ...saved, isActive: false }, saved)).toBe(
      true,
    );
    expect(isDiscountDraftDirty({ ...saved, targetIds: ["x"] }, saved)).toBe(
      true,
    );
  });

  it("generates the code shape the spec asks for", () => {
    const code = generateCode(() => 0);

    expect(code).toMatch(/^PROMO-[A-Z0-9]{5}$/);
    expect(code).toBe("PROMO-AAAAA");
  });

  it("derives the header status from the draft's own window", () => {
    const now = new Date("2026-11-15T00:00:00.000Z");

    expect(
      draftStatus({ ...filled(), startDate: "2026-11-01T00:00" }, now),
    ).toBe("active");
    expect(
      draftStatus({ ...filled(), startDate: "2026-12-01T00:00" }, now),
    ).toBe("scheduled");
    expect(
      draftStatus(
        {
          ...filled(),
          startDate: "2026-11-01T00:00",
          hasEndDate: true,
          endDate: "2026-11-10T00:00",
        },
        now,
      ),
    ).toBe("expired");
    expect(draftStatus({ ...filled(), isActive: false }, now)).toBe("disabled");
  });

  it("writes the live summary from the draft", () => {
    const segments = summaryOf(
      {
        ...filled(),
        minRequirementType: "minimum_amount",
        minRequirementValue: "200000",
        limitTotal: true,
        usageLimitTotal: "100",
        limitPerCustomer: true,
        usageLimitPerCustomer: "1",
      },
      "vi",
      t,
    );

    expect(segments).toContain("discounts.summary_percent 20%");
    expect(segments).toContain("discounts.summary_all_products");
    expect(segments).toContain("discounts.min_amount 200.000 ₫");
    expect(segments).toContain(
      "discounts.summary_limit 100 (1discounts.summary_per_customer)",
    );
  });

  it("names a duplicate code instead of the generic refusal", () => {
    // The generic sentence says "nothing was saved", which reads as a lie right
    // after a successful save; a duplicate code is the one refusal the operator
    // can fix in place.
    expect(
      discountErrorKey({ code: "CONFLICT", data: { field: "code" } }),
    ).toBe("discounts.error_code_taken");
    expect(discountErrorKey({ data: { code: "CONFLICT" } })).toBe(
      "discounts.error_code_taken",
    );
    expect(discountErrorKey({ code: "BAD_REQUEST" })).toBe(
      "discounts.error_generic",
    );
    expect(discountErrorKey(new Error("boom"))).toBe("discounts.error_generic");
    expect(discountErrorKey(null)).toBe("discounts.error_generic");
  });

  it("seeds an edit draft from the server row", () => {
    const draft = draftFromDiscount(item);

    expect(draft).toMatchObject({
      title: "Flash sale",
      code: "FLASH20",
      type: "percentage",
      value: "20",
      limitTotal: false,
      hasEndDate: false,
      isActive: true,
    });
    expect(draft.startDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
