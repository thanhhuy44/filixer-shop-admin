import type { CreateCustomerInput } from "@/orpc/schema/customer";

/**
 * Draft model for `/admin/customers/new` — Screen 14 §4.14, the "one submit"
 * screen: contact details + first address + first note become a single
 * `customers.create` call, which the procedure already writes in one
 * transaction. No second request, no half-created customer.
 *
 * Pure helpers only: the form component renders them and the route owns the
 * mutation, so validation is testable without a router or a server.
 */

/** Mirrors `MAX_TAG_LENGTH` / `MAX_PRODUCT_TAGS` in `@/orpc/schema/product`. */
export const CUSTOMER_TAG_MAX_LENGTH = 64;
export const CUSTOMER_TAG_MAX_COUNT = 20;
/** Mirrors `AddCustomerNoteInputSchema` and the composer on the detail screen. */
export const CUSTOMER_NOTE_MAX_LENGTH = 2000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CustomerAddressDraft {
  readonly addressLine1: string;
  readonly city: string;
  readonly province: string;
  readonly phone: string;
}

export interface CustomerDraft {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  readonly tags: readonly string[];
  readonly note: string;
  /** The address card is opt-in: a phone contact often has no address yet. */
  readonly withAddress: boolean;
  readonly address: CustomerAddressDraft;
}

export type CustomerDraftField =
  "contact" | "email" | "addressLine1" | "addressCity" | "note";

export type CustomerDraftErrors = Partial<Record<CustomerDraftField, string>>;

export const emptyCustomerDraft = (): CustomerDraft => ({
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  tags: [],
  note: "",
  withAddress: false,
  address: { addressLine1: "", city: "", province: "", phone: "" },
});

/**
 * A customer with no name, no email and no phone is a row nobody can find
 * again, so the form asks for at least one way to reach them. The server
 * enforces the same rule (`CreateCustomerInputSchema.superRefine`, TASK-15.9);
 * it stays here too so the user gets the message before a round trip instead of
 * reading it as a `400` from the RPC.
 */
export const validateCustomerDraft = (
  draft: CustomerDraft,
): CustomerDraftErrors => {
  const errors: CustomerDraftErrors = {};
  const hasContact =
    draft.firstName.trim() !== "" ||
    draft.lastName.trim() !== "" ||
    draft.email.trim() !== "" ||
    draft.phone.trim() !== "";

  if (!hasContact) errors.contact = "customers.error_need_contact";
  if (draft.email.trim() !== "" && !EMAIL_PATTERN.test(draft.email.trim())) {
    errors.email = "customers.error_email";
  }
  if (draft.note.trim().length > CUSTOMER_NOTE_MAX_LENGTH) {
    errors.note = "customers.error_note_long";
  }
  if (draft.withAddress) {
    if (draft.address.addressLine1.trim() === "") {
      errors.addressLine1 = "customers.error_address_line1";
    }
    if (draft.address.city.trim() === "") {
      errors.addressCity = "customers.error_address_city";
    }
  }

  return errors;
};

const optional = (value: string): string | null =>
  value.trim() === "" ? null : value.trim();

/** `customers.create` input: one call carrying contact, address and note. */
export const toCreateInput = (draft: CustomerDraft): CreateCustomerInput => ({
  firstName: optional(draft.firstName),
  lastName: optional(draft.lastName),
  email: optional(draft.email),
  phone: optional(draft.phone),
  tags: [...draft.tags],
  note: optional(draft.note),
  address: draft.withAddress
    ? {
        addressLine1: draft.address.addressLine1.trim(),
        city: draft.address.city.trim(),
        // The procedure's own default; stated here so the payload is complete
        // instead of relying on the server to fill it in.
        country: "VN",
        province: optional(draft.address.province),
        // The first address of a new customer is its default by definition; the
        // procedure sets this itself and enforces one default per customer.
        isDefault: true,
      }
    : null,
});

export const isCustomerDraftDirty = (draft: CustomerDraft): boolean => {
  const empty = emptyCustomerDraft();

  return (
    draft.firstName.trim() !== "" ||
    draft.lastName.trim() !== "" ||
    draft.email.trim() !== "" ||
    draft.phone.trim() !== "" ||
    draft.tags.length > 0 ||
    draft.note.trim() !== "" ||
    (draft.withAddress &&
      (draft.address.addressLine1.trim() !== "" ||
        draft.address.city.trim() !== "" ||
        draft.address.province.trim() !== "" ||
        draft.address.phone.trim() !== "")) ||
    draft.withAddress !== empty.withAddress
  );
};

/**
 * Adds a tag the way the product form does: trimmed, no empty value, no
 * case-insensitive duplicate, capped — because the procedure rejects all three
 * and a rejected save at the end of a long form is the worst place to learn it.
 */
export const addTag = (
  tags: readonly string[],
  raw: string,
): readonly string[] => {
  const tag = raw.trim();

  if (tag === "" || tag.length > CUSTOMER_TAG_MAX_LENGTH) return tags;
  if (tags.length >= CUSTOMER_TAG_MAX_COUNT) return tags;
  if (tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
    return tags;
  }

  return [...tags, tag];
};

export const removeTag = (
  tags: readonly string[],
  tag: string,
): readonly string[] => tags.filter((existing) => existing !== tag);
