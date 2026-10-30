import type { ReactNode } from "react";

import { PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Translate } from "@/i18n/context";

import type {
  CollectionDraft,
  DraftErrors,
  RuleColumn,
  RuleDraft,
  RulesMatchPolicy,
} from "../editor-model";
import { isNumericColumn, relationsFor } from "../editor-model";

/**
 * Smart-collection rule builder — spec §4.10, card 3A.
 *
 * Presentational on purpose: every change is reported through a handler and the
 * preview count arrives as a prop, so the component is testable without the
 * oRPC client and the route decides when `previewCollectionRule` runs.
 *
 * The relation select only offers the pairs `editor-model.ts` allows for the
 * chosen column, which mirrors the server's `superRefine` matrix — the UI cannot
 * offer a combination the API would reject.
 */

export interface RuleBuilderProps {
  readonly draft: CollectionDraft;
  readonly errors: DraftErrors;
  readonly t: Translate;
  readonly onAddRule: () => void;
  readonly onRemoveRule: (id: string) => void;
  readonly onUpdateRule: (
    id: string,
    patch: Partial<Omit<RuleDraft, "id">>,
  ) => void;
  readonly onPolicyChange: (policy: RulesMatchPolicy) => void;
  /** `null` = no answer yet; the route owns the query. */
  readonly previewCount: number | null;
  readonly previewPending: boolean;
  readonly canPreview: boolean;
}

export const RuleBuilder = ({
  draft,
  errors,
  t,
  onAddRule,
  onRemoveRule,
  onUpdateRule,
  onPolicyChange,
  previewCount,
  previewPending,
  canPreview,
}: RuleBuilderProps): ReactNode => (
  <div className="flex flex-col gap-4" data-testid="rule-builder">
    <Field>
      <FieldLabel>{t("collections.rule_policy")}</FieldLabel>
      <RadioGroup
        value={draft.rulesMatchPolicy}
        onValueChange={(value) => onPolicyChange(value as RulesMatchPolicy)}
        className="gap-2"
      >
        {(["all", "any"] as const).map((policy) => (
          <label
            key={policy}
            className="flex items-start gap-2 text-sm text-foreground"
          >
            <RadioGroupItem
              value={policy}
              data-testid={`rule-policy-${policy}`}
              className="mt-0.5"
            />
            <span className="flex flex-col">
              <span className="font-medium">
                {t(`collections.policy_${policy}`)}
              </span>
              <span className="text-xs text-fg-secondary">
                {t(`collections.policy_${policy}_hint`)}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </Field>

    <div className="flex flex-col gap-2">
      {draft.rules.map((rule, index) => {
        const rowError = errors[rule.id];

        return (
          <div
            key={rule.id}
            data-testid={`rule-row-${rule.id}`}
            className="flex flex-col gap-2 rounded-md border border-border p-2 sm:flex-row sm:items-start"
          >
            <Select
              value={rule.column}
              onValueChange={(value) =>
                onUpdateRule(rule.id, { column: value as RuleColumn })
              }
            >
              <SelectTrigger
                className="h-9 sm:w-40"
                aria-label={`${t("collections.rule_column")} ${index + 1}`}
                data-testid={`rule-column-${rule.id}`}
              >
                <SelectValue>
                  {(value: string) => t(`collections.column_${value}`)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(["title", "price", "tag", "vendor"] as const).map(
                  (column) => (
                    <SelectItem key={column} value={column}>
                      {t(`collections.column_${column}`)}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>

            <Select
              value={rule.relation}
              onValueChange={(value) =>
                onUpdateRule(rule.id, {
                  relation: value as RuleDraft["relation"],
                })
              }
            >
              <SelectTrigger
                className="h-9 sm:w-40"
                aria-label={`${t("collections.rule_relation")} ${index + 1}`}
                data-testid={`rule-relation-${rule.id}`}
              >
                <SelectValue>
                  {(value: string) => t(`collections.relation_${value}`)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {relationsFor(rule.column).map((relation) => (
                  <SelectItem key={relation} value={relation}>
                    {t(`collections.relation_${relation}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Input
              value={rule.condition}
              onChange={(event) =>
                onUpdateRule(rule.id, { condition: event.target.value })
              }
              inputMode={isNumericColumn(rule.column) ? "numeric" : "text"}
              type={isNumericColumn(rule.column) ? "number" : "text"}
              placeholder={t("collections.rule_condition")}
              aria-label={`${t("collections.rule_condition")} ${index + 1}`}
              aria-invalid={Boolean(rowError)}
              className="h-9 flex-1"
              data-testid={`rule-condition-${rule.id}`}
            />

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 shrink-0"
              aria-label={t("collections.remove_rule")}
              // Spec §4.10: the last row cannot be removed, a smart collection
              // with no rules matches nothing.
              disabled={draft.rules.length <= 1}
              onClick={() => onRemoveRule(rule.id)}
              data-testid={`rule-remove-${rule.id}`}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>

            {rowError ? (
              <p className="text-sm text-destructive sm:w-full">
                {t(rowError)}
              </p>
            ) : null}
          </div>
        );
      })}

      <div>
        <Button
          type="button"
          variant="outline"
          onClick={onAddRule}
          data-testid="rule-add"
        >
          <PlusIcon aria-hidden="true" />
          {t("collections.add_rule")}
        </Button>
      </div>
    </div>

    {errors.rules ? (
      <p className="text-sm text-destructive">{t(errors.rules)}</p>
    ) : null}

    <div
      className="rounded-md border border-border bg-surface-raised px-3 py-2"
      data-testid="rule-preview"
      aria-live="polite"
    >
      <p className="text-sm text-foreground">
        {!canPreview
          ? t("collections.preview_blocked")
          : previewPending
            ? t("collections.preview_pending")
            : `${t("collections.preview_prefix")} ${previewCount ?? "—"} ${t("collections.preview_suffix")}`}
      </p>
      <FieldDescription>
        {t("collections.preview_only_active")}
      </FieldDescription>
    </div>
  </div>
);
