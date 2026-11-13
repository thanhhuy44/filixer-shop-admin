import { useState } from "react";
import type { ReactNode } from "react";

import { PlusIcon, Trash2Icon } from "lucide-react";

import { ImageSelect } from "@/components/media/image-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLocale } from "@/i18n/context";

import type { CollectionDraft, DraftErrors } from "./editor-model";
import {
  addRule,
  canPreview,
  isDirty,
  removeRule,
  updateRule,
  withSlug,
  withTitle,
} from "./editor-model";
import { ProductPicker } from "./product-picker";
import type { PickerProduct } from "./product-picker";
import { RuleBuilder } from "./rule-builder";

/**
 * Collection editor body — spec §4.10 (Screen 10).
 *
 * Two-column layout like the product editor: the left column owns identity and
 * the curation model, the right column owns publishing. The draft is owned by
 * the route (it needs it for the mutation), so every field reports through
 * `onDraftChange`; only the picker dialog's open state is local, which is
 * UI-only and not worth lifting.
 */

export interface CollectionEditorProps {
  readonly draft: CollectionDraft;
  readonly saved: CollectionDraft;
  readonly errors: DraftErrors;
  readonly canWrite: boolean;
  /** Collection uuid, so uploads land in `collections/<id>/`; omitted on create. */
  readonly collectionId?: string;
  readonly isNew: boolean;
  readonly isSaving: boolean;
  readonly previewCount: number | null;
  readonly previewPending: boolean;
  readonly pickerProducts: readonly PickerProduct[];
  /** id -> row data, so a manual collection shows names, not uuids. */
  readonly productsById: Readonly<Record<string, PickerProduct | undefined>>;
  readonly pickerLoading: boolean;
  /** Server failure copy for save/delete, if any. */
  readonly mutationError?: string | null;
  readonly onDraftChange: (draft: CollectionDraft) => void;
  readonly onSave: () => void;
  readonly onCancel: () => void;
  readonly onDelete: () => void;
  readonly onPickerSearch: (query: string) => void;
  readonly onPickerAdd: (productIds: readonly string[]) => void;
}

export const CollectionEditor = ({
  draft,
  saved,
  errors,
  canWrite,
  collectionId,
  isNew,
  isSaving,
  previewCount,
  previewPending,
  pickerProducts,
  productsById,
  pickerLoading,
  mutationError = null,
  onDraftChange,
  onSave,
  onCancel,
  onDelete,
  onPickerSearch,
  onPickerAdd,
}: CollectionEditorProps): ReactNode => {
  const { t } = useLocale();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerSelection, setPickerSelection] = useState<readonly string[]>([]);

  const dirty = isDirty(draft, saved);
  const readOnly = !canWrite;

  const openPicker = (): void => {
    setPickerQuery("");
    setPickerSelection([]);
    setPickerOpen(true);
  };

  const confirmPicker = (): void => {
    onPickerAdd(pickerSelection);
    setPickerOpen(false);
  };

  return (
    <div className="flex flex-col gap-4 pb-24" data-testid="collection-editor">
      {/*
       * One `h1` naming the screen (TASK-15.11). The edit screen uses the saved
       * title, so the heading stays stable while the operator edits the name
       * field and still says which collection is open.
       */}
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold text-foreground">
          {isNew
            ? t("collections.new_title")
            : saved.title.trim()
              ? saved.title
              : t("collections.title")}
        </h1>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("collections.general_title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field data-invalid={Boolean(errors.title)}>
                  <FieldLabel htmlFor="collection-title">
                    {t("collections.field_title")}
                  </FieldLabel>
                  <Input
                    id="collection-title"
                    value={draft.title}
                    disabled={readOnly}
                    aria-invalid={Boolean(errors.title)}
                    onChange={(event) =>
                      onDraftChange(withTitle(draft, event.target.value))
                    }
                    data-testid="collection-title"
                  />
                  {errors.title ? (
                    <FieldError>{t(errors.title)}</FieldError>
                  ) : null}
                </Field>

                <Field data-invalid={Boolean(errors.slug)}>
                  <FieldLabel htmlFor="collection-slug">
                    {t("collections.field_slug")}
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-fg-secondary">
                      /collections/
                    </span>
                    <Input
                      id="collection-slug"
                      value={draft.slug}
                      disabled={readOnly}
                      aria-invalid={Boolean(errors.slug)}
                      onChange={(event) =>
                        onDraftChange(withSlug(draft, event.target.value))
                      }
                      data-testid="collection-slug"
                    />
                  </div>
                  {errors.slug ? (
                    <FieldError>{t(errors.slug)}</FieldError>
                  ) : (
                    <FieldDescription>
                      {t("collections.field_slug_hint")}
                    </FieldDescription>
                  )}
                </Field>

                <Field>
                  <FieldLabel htmlFor="collection-description">
                    {t("collections.field_description")}
                  </FieldLabel>
                  <Textarea
                    id="collection-description"
                    value={draft.description}
                    disabled={readOnly}
                    rows={3}
                    onChange={(event) =>
                      onDraftChange({
                        ...draft,
                        description: event.target.value,
                      })
                    }
                    data-testid="collection-description"
                  />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("collections.type_title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={draft.type}
                onValueChange={(value) =>
                  onDraftChange({
                    ...draft,
                    type: value as CollectionDraft["type"],
                  })
                }
                className="gap-3"
              >
                {(["manual", "smart"] as const).map((type) => (
                  <label
                    key={type}
                    className="flex items-start gap-2 text-sm text-foreground"
                  >
                    <RadioGroupItem
                      value={type}
                      disabled={readOnly}
                      className="mt-0.5"
                      data-testid={`collection-type-${type}`}
                    />
                    <span className="flex flex-col">
                      <span className="font-medium">
                        {t(`collections.type_${type}`)}
                      </span>
                      <span className="text-xs text-fg-secondary">
                        {t(`collections.type_${type}_hint`)}
                      </span>
                    </span>
                  </label>
                ))}
              </RadioGroup>
            </CardContent>
          </Card>

          {draft.type === "smart" ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("collections.rules_title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <RuleBuilder
                  draft={draft}
                  errors={errors}
                  t={t}
                  previewCount={previewCount}
                  previewPending={previewPending}
                  canPreview={canPreview(draft)}
                  onAddRule={() => onDraftChange(addRule(draft))}
                  onRemoveRule={(id) => onDraftChange(removeRule(draft, id))}
                  onUpdateRule={(id, patch) =>
                    onDraftChange(updateRule(draft, id, patch))
                  }
                  onPolicyChange={(policy) =>
                    onDraftChange({ ...draft, rulesMatchPolicy: policy })
                  }
                />
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{t("collections.products_title")}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-fg-secondary">
                    {t("collections.products_count_prefix")}{" "}
                    {draft.productIds.length}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={readOnly}
                    onClick={openPicker}
                    data-testid="collection-add-products"
                  >
                    <PlusIcon aria-hidden="true" />
                    {t("collections.picker_title")}
                  </Button>
                </div>
                {draft.productIds.length === 0 ? (
                  <p
                    className="text-sm text-fg-secondary"
                    data-testid="collection-products-empty"
                  >
                    {t("collections.products_empty")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {draft.productIds.map((productId) => (
                      <li
                        key={productId}
                        className="flex h-10 items-center justify-between gap-2 rounded-md border border-border px-2"
                        data-testid={`collection-product-${productId}`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {productsById[productId]?.thumbnailUrl ? (
                            <img
                              src={productsById[productId].thumbnailUrl ?? ""}
                              alt=""
                              className="size-6 rounded-sm border border-border/40 object-cover"
                            />
                          ) : null}
                          <span className="truncate text-sm text-foreground">
                            {productsById[productId]?.title ?? productId}
                          </span>
                          {productsById[productId] ? (
                            <span className="truncate font-mono text-xs text-fg-secondary">
                              {productsById[productId].sku}
                            </span>
                          ) : null}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t("collections.remove_product")}
                          disabled={readOnly}
                          onClick={() =>
                            onDraftChange({
                              ...draft,
                              productsTouched: true,
                              productIds: draft.productIds.filter(
                                (id) => id !== productId,
                              ),
                            })
                          }
                          data-testid={`collection-remove-product-${productId}`}
                        >
                          <Trash2Icon aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("collections.publishing_title")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <FieldLabel htmlFor="collection-published">
                  {t("collections.field_published")}
                </FieldLabel>
                <Switch
                  id="collection-published"
                  checked={draft.isPublished}
                  disabled={readOnly}
                  onCheckedChange={(checked) =>
                    onDraftChange({ ...draft, isPublished: checked })
                  }
                  data-testid="collection-published"
                />
              </div>
              <FieldDescription>
                {t("collections.field_published_hint")}
              </FieldDescription>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("collections.image_title")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <ImageSelect
                value={draft.imageUrl === "" ? null : draft.imageUrl}
                onChange={(next) =>
                  onDraftChange({ ...draft, imageUrl: next ?? "" })
                }
                scope="collection"
                entityId={collectionId}
                ariaLabel={t("collections.image_title")}
                readOnly={readOnly}
                testId="collection-image"
              />
              <FieldDescription>{t("collections.image_hint")}</FieldDescription>
            </CardContent>
          </Card>

          {!isNew && canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>{t("collections.danger_title")}</CardTitle>
              </CardHeader>
              <CardContent>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={onDelete}
                  data-testid="collection-delete"
                >
                  <Trash2Icon aria-hidden="true" />
                  {t("collections.delete")}
                </Button>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {mutationError ? (
        <p
          role="alert"
          className="text-sm text-destructive"
          data-testid="collection-mutation-error"
        >
          {t(mutationError)}
        </p>
      ) : null}

      {dirty && canWrite ? (
        <div
          className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 md:px-6"
          data-testid="collection-dirty-footer"
        >
          <p className="text-sm text-fg-secondary">
            {t("collections.unsaved_changes")}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              data-testid="collection-cancel"
            >
              {t("collections.discard")}
            </Button>
            <Button
              type="button"
              onClick={onSave}
              disabled={isSaving}
              data-testid="collection-save"
            >
              {isSaving ? t("collections.saving") : t("collections.save")}
            </Button>
          </div>
        </div>
      ) : null}

      <ProductPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        t={t}
        query={pickerQuery}
        onQueryChange={(next) => {
          setPickerQuery(next);
          onPickerSearch(next);
        }}
        products={pickerProducts}
        selected={pickerSelection}
        alreadyAdded={draft.productIds}
        loading={pickerLoading}
        onToggle={(productId) =>
          setPickerSelection((current) =>
            current.includes(productId)
              ? current.filter((id) => id !== productId)
              : [...current, productId],
          )
        }
        onConfirm={confirmPicker}
      />
    </div>
  );
};
