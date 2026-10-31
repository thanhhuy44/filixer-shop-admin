/**
 * Customer directory domain model (Screen 13 §4.13). Pure helpers only, so the
 * table and its tests never touch oRPC or the router.
 *
 * `totalOrders` / `totalSpent` are real fields that are **always** 0 / "0.00" in
 * the MVP: orders do not exist until Phase 7. The screen shows those zeros with
 * this comment as the reason, rather than hiding the columns or inventing
 * numbers.
 */

export interface CustomerLike {
  readonly firstName: string | null;
  readonly lastName: string | null;
}

/** Joined name, or "" when the customer has neither name part. */
export const fullNameOf = (customer: CustomerLike): string =>
  [customer.firstName, customer.lastName]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" ");

/**
 * Up to two initials for the avatar: "Nguyễn Văn An" -> "NA", "An" -> "A".
 * Falls back to "?" so the avatar never renders an empty circle.
 */
export const initialsOf = (name: string): string => {
  const parts = name.split(/\s+/).filter((part) => part !== "");

  if (parts.length === 0) return "?";

  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";

  return `${first}${last}`.toUpperCase() || "?";
};

/** §4.13 col 5: at most two tags, the rest counted. */
export const TAG_PREVIEW_COUNT = 2;

export interface TagPreview {
  readonly visible: readonly string[];
  readonly hidden: number;
}

export const tagPreviewOf = (tags: readonly string[]): TagPreview => ({
  visible: tags.slice(0, TAG_PREVIEW_COUNT),
  hidden: Math.max(0, tags.length - TAG_PREVIEW_COUNT),
});

/**
 * Currency for the spent column. The procedure returns a numeric string
 * ("0.00"), so this parses once and formats in the app locale; an unparseable
 * value renders as 0 rather than "NaN ₫".
 */
export const formatSpent = (totalSpent: string, locale: string): string => {
  const value = Number.parseFloat(totalSpent);
  const safe = Number.isFinite(value) ? value : 0;

  return `${new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(safe)} ₫`;
};

/**
 * Message key for a refused mutation. oRPC exposes the procedure's status as
 * `code` and a handler's own discriminator as `data.code`, so both are read
 * here. A screen that refuses a save and says nothing is the failure this
 * closes: the address dialog used to accept the same address twice with no
 * message at all.
 */
export const customerErrorKey = (error: unknown): string => {
  if (typeof error === "object" && error !== null) {
    const { code, data } = error as {
      code?: unknown;
      data?: { code?: unknown };
    };
    const discriminator = data?.code ?? code;

    if (discriminator === "NOT_FOUND") return "customers.error_not_found";
    if (discriminator === "FORBIDDEN") return "customers.error_forbidden";
  }

  return "customers.error_generic";
};
