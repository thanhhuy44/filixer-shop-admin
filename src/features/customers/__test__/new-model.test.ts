import { describe, expect, it } from "vitest";

import {
  addTag,
  emptyCustomerDraft,
  isCustomerDraftDirty,
  removeTag,
  toCreateInput,
  validateCustomerDraft,
} from "../new-model";

describe("customer new model", () => {
  it("asks for at least one way to reach the customer", () => {
    // An empty record is a row nobody can find again. The server rejects it too
    // (TASK-15.9); this client rule is the instant-feedback copy of that.
    expect(validateCustomerDraft(emptyCustomerDraft()).contact).toBe(
      "customers.error_need_contact",
    );

    for (const draft of [
      { firstName: "An" },
      { lastName: "Nguyễn" },
      { email: "an@example.com" },
      { phone: "0901234567" },
    ]) {
      expect(
        validateCustomerDraft({ ...emptyCustomerDraft(), ...draft }).contact,
      ).toBeUndefined();
    }
  });

  it("rejects a malformed email before the server does", () => {
    const draft = { ...emptyCustomerDraft(), email: "an@example" };

    expect(validateCustomerDraft(draft).email).toBe("customers.error_email");
    expect(
      validateCustomerDraft({ ...draft, email: "an@example.com" }).email,
    ).toBeUndefined();
  });

  it("only requires the address fields once the address card is on", () => {
    const withoutAddress = { ...emptyCustomerDraft(), firstName: "An" };

    expect(validateCustomerDraft(withoutAddress)).toEqual({});

    const withAddress = { ...withoutAddress, withAddress: true };

    expect(validateCustomerDraft(withAddress).addressLine1).toBe(
      "customers.error_address_line1",
    );
    expect(validateCustomerDraft(withAddress).addressCity).toBe(
      "customers.error_address_city",
    );
  });

  it("sends one create payload with contact, address and note together", () => {
    const draft = {
      ...emptyCustomerDraft(),
      firstName: " An ",
      email: "an@example.com",
      note: "Khách quen",
      tags: ["VIP"],
      withAddress: true,
      address: {
        addressLine1: " 12 Lê Lợi ",
        city: "HCM",
        province: "",
        phone: "",
      },
    };

    expect(toCreateInput(draft)).toEqual({
      firstName: "An",
      lastName: null,
      email: "an@example.com",
      phone: null,
      tags: ["VIP"],
      note: "Khách quen",
      address: {
        addressLine1: "12 Lê Lợi",
        city: "HCM",
        country: "VN",
        province: null,
        isDefault: true,
      },
    });
  });

  it("sends no address at all when the card is off", () => {
    expect(
      toCreateInput({ ...emptyCustomerDraft(), firstName: "An" }).address,
    ).toBeNull();
  });

  it("treats a blank form as clean and anything typed as dirty", () => {
    expect(isCustomerDraftDirty(emptyCustomerDraft())).toBe(false);
    expect(isCustomerDraftDirty({ ...emptyCustomerDraft(), phone: "09" })).toBe(
      true,
    );
    expect(
      isCustomerDraftDirty({ ...emptyCustomerDraft(), withAddress: true }),
    ).toBe(true);
  });

  it("adds tags the way the procedure accepts them", () => {
    const tags = addTag([], " VIP ");

    expect(tags).toEqual(["VIP"]);
    // Case-insensitive duplicates, blanks and over-long tags are dropped here
    // rather than by a rejected save at the end of the form.
    expect(addTag(tags, "vip")).toBe(tags);
    expect(addTag(tags, "   ")).toBe(tags);
    expect(addTag(tags, "x".repeat(65))).toBe(tags);
    expect(removeTag(tags, "VIP")).toEqual([]);
  });
});
