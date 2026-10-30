import { describe, expect, it } from "vitest";

import {
  addRule,
  canPreview,
  draftFromCollection,
  emptyCollectionDraft,
  isDirty,
  isDraftValid,
  makeRule,
  relationsFor,
  removeRule,
  toMutationInput,
  updateRule,
  validateDraft,
  withSlug,
  withTitle,
} from "../editor-model";
import type { CollectionDraft } from "../editor-model";

const validDraft = (): CollectionDraft => ({
  ...emptyCollectionDraft(),
  title: "Áo thun mùa hè",
  slug: "ao-thun-mua-he",
  slugTouched: true,
});

describe("rule relations per column", () => {
  it("offers only the pairs spec §4.10 allows", () => {
    expect(relationsFor("title")).toEqual(["contains", "equals"]);
    expect(relationsFor("price")).toEqual([
      "greater_than",
      "less_than",
      "equals",
    ]);
    expect(relationsFor("tag")).toEqual(["equals", "contains"]);
    expect(relationsFor("vendor")).toEqual(["equals", "contains"]);
  });

  it("keeps the default relation stable when a column gains one", () => {
    // `equals` stays first for tag, so an existing row does not silently change
    // meaning when `contains` is added to the allowed set.
    expect(relationsFor("tag")[0]).toBe("equals");
  });

  it("never offers a numeric relation on a text column", () => {
    for (const column of ["title", "tag", "vendor"] as const) {
      expect(relationsFor(column)).not.toContain("greater_than");
      expect(relationsFor(column)).not.toContain("less_than");
    }
  });
});

describe("slug autofill", () => {
  it("derives the slug from the title while it is untouched", () => {
    const draft = withTitle(emptyCollectionDraft(), "Đồ mùa đông");

    expect(draft.slug).toBe("do-mua-dong");
    expect(draft.slugTouched).toBe(false);
  });

  it("stops autofilling once the user edits the slug", () => {
    const edited = withSlug(emptyCollectionDraft(), "tu-dat");
    const retitled = withTitle(edited, "Tên khác");

    expect(retitled.slug).toBe("tu-dat");
    expect(retitled.title).toBe("Tên khác");
  });
});

describe("rule rows", () => {
  it("adds a row with the first allowed relation for its column", () => {
    const draft = addRule(validDraft());

    expect(draft.rules).toHaveLength(1);
    expect(draft.rules[0]).toMatchObject({
      column: "title",
      relation: "contains",
    });
  });

  it("drops a row by its client id", () => {
    const two = addRule(addRule(validDraft()));
    const removed = removeRule(two, two.rules[0].id);

    expect(removed.rules).toHaveLength(1);
    expect(removed.rules[0].id).toBe(two.rules[1].id);
  });

  it("coerces the relation when the column changes to one that forbids it", () => {
    const withPrice = addRule(validDraft());
    const ruleId = withPrice.rules[0].id;
    const asPrice = updateRule(withPrice, ruleId, {
      column: "price",
      relation: "greater_than",
      condition: "500000",
    });
    const asTag = updateRule(asPrice, ruleId, { column: "tag" });

    expect(asTag.rules[0].relation).toBe("equals");
    expect(asTag.rules[0].condition).toBe("500000");
  });
});

describe("validation", () => {
  it("accepts a manual collection with a title and a slug", () => {
    expect(validateDraft(validDraft())).toEqual({});
    expect(isDraftValid(validDraft())).toBe(true);
  });

  it("rejects an empty title and a slug outside the pattern", () => {
    const errors = validateDraft({
      ...validDraft(),
      title: "   ",
      slug: "Ao Thun",
    });

    expect(errors.title).toBe("collections.error_title");
    expect(errors.slug).toBe("collections.error_slug");
  });

  it("requires at least one rule for a smart collection", () => {
    const errors = validateDraft({ ...validDraft(), type: "smart" });

    expect(errors.rules).toBe("collections.error_rules_empty");
  });

  it("requires a positive number for a price condition", () => {
    const draft = addRule({ ...validDraft(), type: "smart" });
    const ruleId = draft.rules[0].id;

    const withText = updateRule(draft, ruleId, {
      column: "price",
      relation: "greater_than",
      condition: "abc",
    });
    const withZero = updateRule(withText, ruleId, { condition: "0" });
    const withNumber = updateRule(withText, ruleId, { condition: "500000" });

    expect(validateDraft(withText)[ruleId]).toBe(
      "collections.error_condition_number",
    );
    expect(validateDraft(withZero)[ruleId]).toBe(
      "collections.error_condition_number",
    );
    expect(validateDraft(withNumber)[ruleId]).toBeUndefined();
  });

  it("requires a non-empty condition on every row", () => {
    const draft = addRule({ ...validDraft(), type: "smart" });

    expect(validateDraft(draft)[draft.rules[0].id]).toBe(
      "collections.error_condition",
    );
  });

  it("rejects a featured image that is not an http(s) URL", () => {
    expect(
      validateDraft({ ...validDraft(), imageUrl: "javascript:alert(1)" })
        .imageUrl,
    ).toBe("collections.error_image_url");
    expect(
      validateDraft({ ...validDraft(), imageUrl: "https://cdn.test/a.webp" })
        .imageUrl,
    ).toBeUndefined();
  });
});

describe("toMutationInput", () => {
  it("drops client rule ids and trims the text fields", () => {
    const draft = addRule({
      ...validDraft(),
      title: "  Áo thun  ",
      type: "smart",
    });
    const input = toMutationInput(draft);

    expect(input.title).toBe("Áo thun");
    expect(input.rules).toEqual([
      { column: "title", relation: "contains", condition: "" },
    ]);
    expect(input.rules[0]).not.toHaveProperty("id");
  });

  it("omits product links for smart collections", () => {
    const smart = toMutationInput({
      ...validDraft(),
      type: "smart",
      productIds: ["11111111-1111-4111-8111-111111111111"],
      productsTouched: true,
    });

    expect(smart.productIds).toBeUndefined();
  });

  it("omits untouched product links so a save cannot truncate a long collection", () => {
    const untouched = toMutationInput({
      ...validDraft(),
      type: "manual",
      productIds: ["11111111-1111-4111-8111-111111111111"],
    });

    expect(untouched.productIds).toBeUndefined();
  });

  it("sends the selection once the user actually changed it", () => {
    const touched = toMutationInput({
      ...validDraft(),
      type: "manual",
      productsTouched: true,
      productIds: [
        "11111111-1111-4111-8111-111111111111",
        "22222222-2222-4222-8222-222222222222",
      ],
    });

    expect(touched.productIds).toEqual([
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ]);
  });

  it("clears rules for a manual collection", () => {
    const manual = toMutationInput({
      ...validDraft(),
      type: "manual",
      rules: [makeRule()],
    });

    expect(manual.rules).toEqual([]);
  });

  it("maps an empty image to null", () => {
    expect(toMutationInput(validDraft()).imageUrl).toBeNull();
  });
});

describe("dirty and preview gating", () => {
  it("is not dirty against itself and dirty after a real change", () => {
    const saved = draftFromCollection(
      {
        title: "A",
        slug: "a",
        type: "manual",
        rulesMatchPolicy: "all",
        isPublished: false,
      },
      [],
    );

    expect(isDirty(saved, saved)).toBe(false);
    expect(isDirty(withTitle(saved, "B"), saved)).toBe(true);
  });

  it("ignores whitespace-only differences so the footer does not nag", () => {
    const saved = validDraft();

    expect(isDirty({ ...saved, title: `  ${saved.title}  ` }, saved)).toBe(
      false,
    );
  });

  it("previews only a smart collection with valid rules", () => {
    const manual = validDraft();
    const smartNoRules = { ...manual, type: "smart" as const };
    const smartBase = addRule(smartNoRules);
    const ruleId = smartBase.rules[0].id;
    const smartWithBadPrice = updateRule(smartBase, ruleId, {
      column: "price",
      relation: "greater_than",
      condition: "abc",
    });
    const smartOk = updateRule(smartBase, ruleId, {
      column: "price",
      relation: "greater_than",
      condition: "500000",
    });

    expect(canPreview(manual)).toBe(false);
    expect(canPreview(smartNoRules)).toBe(false);
    expect(canPreview(smartWithBadPrice)).toBe(false);
    expect(canPreview(smartOk)).toBe(true);
  });
});
