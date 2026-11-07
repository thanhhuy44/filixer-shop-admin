import type {
  CreateDiscountInput,
  DiscountAppliesTo,
  DiscountItem,
  DiscountMinRequirement,
  DiscountType,
} from "@/orpc/schema/discount";
import { discountStatusOf } from "@/orpc/schema/discount";

/**
 * Draft model for the discount editor — Screen 6 §4.6.
 *
 * Pure helpers only: the form renders them and the route owns the mutations, so
 * validation, the payload and the prose summary are testable without a router
 * or a server.
 *
 * Two conversions matter and are easy to get wrong:
 * - `datetime-local` inputs carry **local** wall time with no zone, while the
 *   procedure takes ISO strings. `toIsoFromLocal` is the only place that
 *   converts, so a date the operator picked at 23:59 is stored as the instant
 *   they meant.
 * - the payload's numbers are strings in the draft (an input's value is a
 *   string) and numbers in the input schema.
 */

export interface DiscountDraft {
  readonly title: string;
  readonly code: string;
  readonly type: DiscountType;
  readonly value: string;
  readonly appliesTo: DiscountAppliesTo;
  readonly targetIds: readonly string[];
  readonly minRequirementType: DiscountMinRequirement;
  readonly minRequirementValue: string;
  readonly limitTotal: boolean;
  readonly usageLimitTotal: string;
  readonly limitPerCustomer: boolean;
  readonly usageLimitPerCustomer: string;
  readonly isActive: boolean;
  readonly hasEndDate: boolean;
  readonly startDate: string;
  readonly endDate: string;
}

export type DiscountDraftField =
  | "appliesTo"
  | "title"
  | "code"
  | "value"
  | "minRequirementValue"
  | "usageLimitTotal"
  | "usageLimitPerCustomer"
  | "startDate"
  | "endDate";

export type DiscountDraftErrors = Partial<Record<DiscountDraftField, string>>;

/** `YYYY-MM-DDTHH:mm` in local time, the only shape `datetime-local` accepts. */
export const toLocalInputValue = (iso: string): string => {
  const date = new Date(iso);
  const pad = (value: number): string => String(value).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const toIsoFromLocal = (local: string): string =>
  new Date(local).toISOString();

export const emptyDiscountDraft = (now: Date = new Date()): DiscountDraft => ({
  title: "",
  code: "",
  type: "percentage",
  value: "",
  appliesTo: "all_products",
  targetIds: [],
  minRequirementType: "none",
  minRequirementValue: "",
  limitTotal: false,
  usageLimitTotal: "",
  limitPerCustomer: false,
  usageLimitPerCustomer: "",
  isActive: true,
  hasEndDate: false,
  startDate: toLocalInputValue(now.toISOString()),
  endDate: "",
});

export const draftFromDiscount = (item: DiscountItem): DiscountDraft => ({
  title: item.title,
  code: item.code ?? "",
  type: item.type,
  value: item.value,
  appliesTo: item.appliesTo,
  targetIds: item.targetIds,
  minRequirementType: item.minRequirementType,
  minRequirementValue: item.minRequirementValue ?? "",
  limitTotal: item.usageLimitTotal !== null,
  usageLimitTotal:
    item.usageLimitTotal === null ? "" : String(item.usageLimitTotal),
  limitPerCustomer: item.usageLimitPerCustomer !== null,
  usageLimitPerCustomer:
    item.usageLimitPerCustomer === null
      ? ""
      : String(item.usageLimitPerCustomer),
  isActive: item.isActive,
  hasEndDate: item.endDate !== null,
  startDate: toLocalInputValue(item.startDate),
  endDate: item.endDate === null ? "" : toLocalInputValue(item.endDate),
});

const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

/** §4.6: 1–100 for a percentage, a positive amount otherwise. */
const validateValue = (draft: DiscountDraft): string | undefined => {
  if (draft.type === "free_shipping") return undefined;

  const value = Number(draft.value);

  if (draft.value.trim() === "" || !Number.isFinite(value) || value <= 0) {
    return "discounts.error_value_positive";
  }
  if (draft.type === "percentage" && value > 100) {
    return "discounts.error_percentage_max";
  }

  return undefined;
};

export const validateDiscountDraft = (
  draft: DiscountDraft,
): DiscountDraftErrors => {
  const errors: DiscountDraftErrors = {};

  if (draft.title.trim() === "")
    errors.title = "discounts.error_title_required";

  // One message per field, most actionable first: an empty box must say "too
  // short", not "illegal characters" (an empty string fails the charset test
  // too, which is how the first version of this reported the wrong thing).
  const code = draft.code.trim();

  if (code.length < 3) errors.code = "discounts.error_code_short";
  else if (code.length > 50) errors.code = "discounts.error_code_long";
  else if (!CODE_PATTERN.test(code)) {
    errors.code = "discounts.error_code_charset";
  }

  const valueError = validateValue(draft);
  if (valueError) errors.value = valueError;

  if (draft.minRequirementType !== "none") {
    const minimum = Number(draft.minRequirementValue);

    if (
      draft.minRequirementValue.trim() === "" ||
      !Number.isFinite(minimum) ||
      minimum <= 0
    ) {
      errors.minRequirementValue = "discounts.error_min_positive";
    }
  }

  if (draft.limitTotal) {
    const limit = Number(draft.usageLimitTotal);

    if (
      draft.usageLimitTotal.trim() === "" ||
      !Number.isInteger(limit) ||
      limit <= 0
    ) {
      errors.usageLimitTotal = "discounts.error_limit_positive";
    }
  }

  if (draft.limitPerCustomer) {
    const limit = Number(draft.usageLimitPerCustomer);

    if (
      draft.usageLimitPerCustomer.trim() === "" ||
      !Number.isInteger(limit) ||
      limit <= 0
    ) {
      errors.usageLimitPerCustomer = "discounts.error_limit_positive";
    }
  }

  // A scoped discount with no targets would apply to nothing — and a UI that
  // let it save would be worse than one that hides it. The picker is slice 3,
  // so this rule is what stops a half-built scope from reaching the database.
  if (draft.appliesTo !== "all_products" && draft.targetIds.length === 0) {
    errors.appliesTo = "discounts.error_scope_needs_targets";
  }

  if (draft.startDate.trim() === "") {
    errors.startDate = "discounts.error_start_required";
  }
  if (draft.hasEndDate) {
    if (draft.endDate.trim() === "") {
      errors.endDate = "discounts.error_end_required";
    } else if (new Date(draft.endDate) <= new Date(draft.startDate)) {
      // The procedure refines the same rule; catching it here keeps the error
      // next to the field instead of in a rejected request.
      errors.endDate = "discounts.error_end_after_start";
    }
  }

  return errors;
};

const positiveIntOrNull = (enabled: boolean, raw: string): number | null => {
  if (!enabled) return null;

  const parsed = Number.parseInt(raw, 10);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

/** `discounts.create` / `discounts.update` payload (they share these fields). */
export const toMutationInput = (draft: DiscountDraft): CreateDiscountInput => ({
  title: draft.title.trim(),
  isAutomatic: false,
  // §4.6: the code is normalised to upper case; the unique index is on
  // `lower(code)`, so this is presentation only, not the uniqueness rule.
  code: draft.code.trim().toUpperCase(),
  type: draft.type,
  value:
    draft.type === "free_shipping" ? 0 : Number.parseFloat(draft.value) || 0,
  appliesTo: draft.appliesTo,
  targetIds: [...draft.targetIds],
  minRequirementType: draft.minRequirementType,
  minRequirementValue:
    draft.minRequirementType === "none"
      ? 0
      : Number.parseFloat(draft.minRequirementValue) || 0,
  usageLimitTotal: positiveIntOrNull(draft.limitTotal, draft.usageLimitTotal),
  usageLimitPerCustomer: positiveIntOrNull(
    draft.limitPerCustomer,
    draft.usageLimitPerCustomer,
  ),
  isActive: draft.isActive,
  startDate: toIsoFromLocal(draft.startDate),
  endDate: draft.hasEndDate ? toIsoFromLocal(draft.endDate) : null,
});

export const isDiscountDraftDirty = (
  draft: DiscountDraft,
  saved: DiscountDraft,
): boolean =>
  draft.title !== saved.title ||
  draft.code !== saved.code ||
  draft.type !== saved.type ||
  draft.value !== saved.value ||
  draft.appliesTo !== saved.appliesTo ||
  draft.targetIds.join(",") !== saved.targetIds.join(",") ||
  draft.minRequirementType !== saved.minRequirementType ||
  draft.minRequirementValue !== saved.minRequirementValue ||
  draft.limitTotal !== saved.limitTotal ||
  draft.usageLimitTotal !== saved.usageLimitTotal ||
  draft.limitPerCustomer !== saved.limitPerCustomer ||
  draft.usageLimitPerCustomer !== saved.usageLimitPerCustomer ||
  draft.isActive !== saved.isActive ||
  draft.hasEndDate !== saved.hasEndDate ||
  draft.startDate !== saved.startDate ||
  draft.endDate !== saved.endDate;

const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const CODE_LENGTH = 5;

/**
 * §4.6 "Generate Random Code": `PROMO-8X9K2`. `random` is injectable so the
 * test asserts the shape rather than the letters.
 */
export const generateCode = (random: () => number = Math.random): string => {
  let suffix = "";

  for (let index = 0; index < CODE_LENGTH; index += 1) {
    const position = Math.floor(random() * CODE_ALPHABET.length);
    suffix += CODE_ALPHABET[position] ?? "X";
  }

  return `PROMO-${suffix}`;
};

/**
 * The status the editor header shows for a draft: the same helper the list and
 * the server use, fed with the draft's own window so the badge follows the form
 * as it is edited.
 */
export const draftStatus = (draft: DiscountDraft, now: Date = new Date()) =>
  discountStatusOf(
    {
      isActive: draft.isActive,
      startDate: draft.startDate === "" ? now : toIsoFromLocal(draft.startDate),
      endDate:
        draft.hasEndDate && draft.endDate !== ""
          ? toIsoFromLocal(draft.endDate)
          : null,
    },
    now,
  );

const money = (value: number, locale: string): string =>
  `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(value)} ₫`;

/**
 * The real-time summary card (§4.6 sidebar): the same facts the payload will
 * carry, written as sentences, so the operator reads the promotion back before
 * saving it. Returns segments rather than one string so the view can join them
 * with the "•" separator and wrap each on its own line on mobile.
 */
export const summaryOf = (
  draft: DiscountDraft,
  locale: string,
  t: (key: string) => string,
): readonly string[] => {
  const segments: string[] = [];
  const value = Number.parseFloat(draft.value) || 0;

  if (draft.type === "free_shipping") {
    segments.push(t("discounts.summary_free_shipping"));
  } else if (draft.type === "percentage") {
    segments.push(`${t("discounts.summary_percent")} ${value}%`);
  } else {
    segments.push(`${t("discounts.summary_amount")} ${money(value, locale)}`);
  }

  if (draft.appliesTo === "all_products") {
    segments.push(t("discounts.summary_all_products"));
  } else if (draft.appliesTo === "specific_collections") {
    segments.push(
      `${t("discounts.summary_collections")} (${draft.targetIds.length})`,
    );
  } else {
    segments.push(
      `${t("discounts.summary_products")} (${draft.targetIds.length})`,
    );
  }

  if (draft.minRequirementType === "minimum_amount") {
    segments.push(
      `${t("discounts.min_amount")} ${money(Number.parseFloat(draft.minRequirementValue) || 0, locale)}`,
    );
  } else if (draft.minRequirementType === "minimum_quantity") {
    segments.push(
      `${t("discounts.summary_min_quantity")} ${draft.minRequirementValue}`,
    );
  }

  if (draft.limitTotal && draft.usageLimitTotal !== "") {
    const perCustomer =
      draft.limitPerCustomer && draft.usageLimitPerCustomer !== ""
        ? ` (${draft.usageLimitPerCustomer}${t("discounts.summary_per_customer")})`
        : "";

    segments.push(
      `${t("discounts.summary_limit")} ${draft.usageLimitTotal}${perCustomer}`,
    );
  }

  if (!draft.isActive) {
    segments.push(t("discounts.summary_inactive"));
  } else if (draft.startDate !== "" && new Date(draft.startDate) > new Date()) {
    segments.push(t("discounts.summary_scheduled"));
  } else {
    segments.push(t("discounts.summary_effective_now"));
  }

  return segments;
};

/**
 * Message key for a refused save. A duplicate code is the one refusal the
 * operator can fix without leaving the form, so it gets its own sentence — the
 * generic "nothing was saved" reads as a lie right after a successful save.
 */
export const discountErrorKey = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const { code, data } = error as {
      code?: unknown;
      data?: { code?: unknown; field?: unknown };
    };

    if (data?.field === "code" || data?.code === "CONFLICT") {
      return "discounts.error_code_taken";
    }
    if (code === "CONFLICT") return "discounts.error_code_taken";
  }

  return "discounts.error_generic";
};
