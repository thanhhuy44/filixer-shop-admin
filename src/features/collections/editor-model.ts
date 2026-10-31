import { SLUG_PATTERN, slugify } from "./model";

/**
 * Collection editor domain model (TASK-3.2 part 2a) — pure data + pure helpers.
 *
 * The editor is a form over `CollectionDraft`; nothing here imports the oRPC
 * client or React, so rule rows, slug autofill and validation can be unit
 * tested directly.
 *
 * The unions below mirror `src/orpc/schema/collection.ts` (TASK-3.1, PR #45).
 * They are declared locally, not imported, because that module is not on this
 * branch yet — and a `import type` from an unmerged file would make the branch
 * unbuildable on its own. Once #45 is merged, the follow-up UI PR adds a parity
 * test that compares these arrays with the zod `.options`, so the two cannot
 * drift silently.
 *
 * The column x relation matrix below is the same one the server enforces in
 * `CollectionRuleInputSchema` (PR #45): the editor offers only those pairs, so
 * a user cannot build `price contains "abc"` or `title greater_than "A"` and
 * then get a validation error from the API. `tag` accepts `contains` because
 * the rule engine matches it over `unnest(products.tags)`.
 */

export const RULE_COLUMNS = ["title", "price", "tag", "vendor"] as const;
export type RuleColumn = (typeof RULE_COLUMNS)[number];

export const RULE_RELATIONS = [
  "equals",
  "contains",
  "greater_than",
  "less_than",
] as const;
export type RuleRelation = (typeof RULE_RELATIONS)[number];

export const RULES_MATCH_POLICIES = ["all", "any"] as const;
export type RulesMatchPolicy = (typeof RULES_MATCH_POLICIES)[number];

export const RELATIONS_BY_COLUMN: Readonly<
  Record<RuleColumn, readonly RuleRelation[]>
> = {
  title: ["contains", "equals"],
  price: ["greater_than", "less_than", "equals"],
  tag: ["equals", "contains"],
  vendor: ["equals", "contains"],
};

/** Columns whose condition is a number, not free text. */
export const NUMERIC_COLUMNS: readonly RuleColumn[] = ["price"];

export const relationsFor = (column: RuleColumn): readonly RuleRelation[] =>
  RELATIONS_BY_COLUMN[column];

export const isNumericColumn = (column: RuleColumn): boolean =>
  NUMERIC_COLUMNS.includes(column);

export interface RuleDraft {
  /** Client-only key; never sent to the server. */
  readonly id: string;
  readonly column: RuleColumn;
  readonly relation: RuleRelation;
  readonly condition: string;
}

export interface CollectionDraft {
  readonly title: string;
  readonly slug: string;
  /** True once the user edits the slug by hand; stops title autofill. */
  readonly slugTouched: boolean;
  readonly description: string;
  readonly type: CollectionTypeDraft;
  readonly rulesMatchPolicy: RulesMatchPolicy;
  readonly rules: readonly RuleDraft[];
  readonly productIds: readonly string[];
  /**
   * True once the picker added or removed a product. `updateCollection` treats
   * a present `productIds` as "replace all links", and the editor only loads the
   * first page, so sending the loaded subset would silently delete the rest of a
   * collection with more than one page of products.
   */
  readonly productsTouched: boolean;
  readonly isPublished: boolean;
  readonly imageUrl: string;
}

/** Re-exported locally so this module does not import the server schema. */
export type CollectionTypeDraft = "manual" | "smart";

/** What the editor needs from a loaded collection; kept narrow on purpose. */
export interface CollectionDraftSource {
  readonly title: string;
  readonly slug: string;
  readonly description?: string | null;
  readonly type: CollectionTypeDraft;
  readonly rulesMatchPolicy: RulesMatchPolicy;
  readonly imageUrl?: string | null;
  readonly isPublished: boolean;
}

let ruleCounter = 0;

/** Stable client key for a rule row (React key + patch targeting). */
const nextRuleId = (): string => {
  ruleCounter += 1;

  return `rule-${ruleCounter}`;
};

export const makeRule = (column: RuleColumn = "title"): RuleDraft => ({
  id: nextRuleId(),
  column,
  relation: relationsFor(column)[0],
  condition: "",
});

export const emptyCollectionDraft = (): CollectionDraft => ({
  title: "",
  slug: "",
  slugTouched: false,
  description: "",
  type: "manual",
  rulesMatchPolicy: "all",
  rules: [],
  productIds: [],
  productsTouched: false,
  isPublished: false,
  imageUrl: "",
});

export const draftFromCollection = (
  collection: CollectionDraftSource,
  rules: readonly {
    readonly column: RuleColumn;
    readonly relation: RuleRelation;
    readonly condition: string;
  }[],
  productIds: readonly string[] = [],
): CollectionDraft => ({
  title: collection.title,
  slug: collection.slug,
  slugTouched: true,
  description: collection.description ?? "",
  type: collection.type,
  rulesMatchPolicy: collection.rulesMatchPolicy,
  rules: rules.map((rule) => ({ ...rule, id: nextRuleId() })),
  productIds,
  productsTouched: false,
  isPublished: collection.isPublished,
  imageUrl: collection.imageUrl ?? "",
});

/** Title autofills the slug until the user takes the slug over. */
export const withTitle = (
  draft: CollectionDraft,
  title: string,
): CollectionDraft =>
  draft.slugTouched
    ? { ...draft, title }
    : { ...draft, title, slug: slugify(title) };

export const withSlug = (
  draft: CollectionDraft,
  slug: string,
): CollectionDraft => ({ ...draft, slug, slugTouched: true });

export const addRule = (draft: CollectionDraft): CollectionDraft => ({
  ...draft,
  rules: [...draft.rules, makeRule()],
});

export const removeRule = (
  draft: CollectionDraft,
  ruleId: string,
): CollectionDraft => ({
  ...draft,
  rules: draft.rules.filter((rule) => rule.id !== ruleId),
});

export const updateRule = (
  draft: CollectionDraft,
  ruleId: string,
  patch: Partial<Omit<RuleDraft, "id">>,
): CollectionDraft => ({
  ...draft,
  rules: draft.rules.map((rule) => {
    if (rule.id !== ruleId) return rule;

    const column = patch.column ?? rule.column;
    // Changing the column can invalidate the relation (e.g. price -> tag drops
    // `greater_than`), so the relation falls back to the first allowed one.
    const allowed = relationsFor(column);
    const relation =
      patch.relation && allowed.includes(patch.relation)
        ? patch.relation
        : allowed.includes(rule.relation)
          ? rule.relation
          : allowed[0];

    return { ...rule, ...patch, column, relation };
  }),
});

export type DraftErrors = Readonly<Record<string, string>>;

/**
 * Field errors as i18n keys, not sentences, so the form translates them and the
 * tests do not depend on copy. Keys are the input ids the form renders.
 */
export const validateDraft = (draft: CollectionDraft): DraftErrors => {
  const errors: Record<string, string> = {};

  if (draft.title.trim() === "") errors.title = "collections.error_title";

  if (!SLUG_PATTERN.test(draft.slug)) errors.slug = "collections.error_slug";

  if (draft.type === "smart" && draft.rules.length === 0) {
    errors.rules = "collections.error_rules_empty";
  }

  for (const rule of draft.rules) {
    if (rule.condition.trim() === "") {
      errors[rule.id] = "collections.error_condition";
      continue;
    }

    if (isNumericColumn(rule.column)) {
      const value = Number(rule.condition);

      if (!Number.isFinite(value) || value <= 0) {
        errors[rule.id] = "collections.error_condition_number";
      }
    }
  }

  if (draft.imageUrl !== "" && !/^https?:\/\//.test(draft.imageUrl)) {
    errors.imageUrl = "collections.error_image_url";
  }

  return errors;
};

export const isDraftValid = (draft: CollectionDraft): boolean =>
  Object.keys(validateDraft(draft)).length === 0;

export interface CollectionMutationDraft {
  readonly title: string;
  readonly slug: string;
  readonly description: string;
  readonly type: CollectionTypeDraft;
  readonly rulesMatchPolicy: RulesMatchPolicy;
  readonly imageUrl: string | null;
  readonly isPublished: boolean;
  productIds?: string[];
  rules: {
    column: RuleColumn;
    relation: RuleRelation;
    condition: string;
  }[];
}

/**
 * Mutation payload; client rule ids are dropped and the fields that belong to
 * the other collection type are cleared, so switching manual -> smart cannot
 * leave stale product links behind (and vice versa).
 */
export const toMutationInput = (
  draft: CollectionDraft,
): CollectionMutationDraft => ({
  title: draft.title.trim(),
  slug: draft.slug,
  description: draft.description.trim(),
  type: draft.type,
  rulesMatchPolicy: draft.rulesMatchPolicy,
  imageUrl: draft.imageUrl === "" ? null : draft.imageUrl,
  isPublished: draft.isPublished,
  // Only sent when the selection actually changed; see `productsTouched`.
  productIds:
    draft.type === "manual" && draft.productsTouched
      ? [...draft.productIds]
      : undefined,
  rules:
    draft.type === "smart"
      ? draft.rules.map((rule) => ({
          column: rule.column,
          relation: rule.relation,
          condition: rule.condition.trim(),
        }))
      : [],
});

const comparable = (draft: CollectionDraft): string =>
  JSON.stringify({
    title: draft.title.trim(),
    slug: draft.slug,
    description: draft.description.trim(),
    type: draft.type,
    rulesMatchPolicy: draft.rulesMatchPolicy,
    isPublished: draft.isPublished,
    imageUrl: draft.imageUrl,
    productIds: draft.productIds,
    rules: draft.rules.map((rule) => [
      rule.column,
      rule.relation,
      rule.condition,
    ]),
  });

/** Dirty check for the unsaved-changes guard and the sticky footer. */
export const isDirty = (
  draft: CollectionDraft,
  saved: CollectionDraft,
): boolean => comparable(draft) !== comparable(saved);

/**
 * The live-preview callout may only fire with at least one rule and no invalid
 * price condition: `previewCollectionRule` requires `rules.min(1)` and a bad
 * number would silently preview the wrong set.
 */
export const canPreview = (draft: CollectionDraft): boolean =>
  draft.type === "smart" &&
  draft.rules.length > 0 &&
  draft.rules.every((rule) => {
    if (rule.condition.trim() === "") return false;
    if (!isNumericColumn(rule.column)) return true;

    const value = Number(rule.condition);

    return Number.isFinite(value) && value > 0;
  });
