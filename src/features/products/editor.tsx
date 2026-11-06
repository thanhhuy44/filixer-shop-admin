import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import type { MediaItem } from "@/components/media/media-uploader";
import { MediaUploader } from "@/components/media/media-uploader";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useLocale } from "@/i18n/context";

import { GeneralSection } from "./components/form/general-section";
import { OptionsSection } from "./components/form/options-section";
import { SidebarCards } from "./components/form/sidebar-cards";
import { VariantMatrix } from "./components/form/variant-matrix";
import {
  buildVariantMatrix,
  validateVariants,
  variantErrorFrom,
} from "./editor-model";
import type { OptionDraft, VariantDraft } from "./editor-model";
import type { ProductStatus } from "./model";

/**
 * Product editor — TASK-2.4. Two-column layout (main ≈65%, sidebar ≈35%,
 * stacked on mobile) with a sticky action bar. Draft state lives here because it
 * is genuinely local form state; nothing is persisted until the catalog
 * procedures exist (TASK-2.2), so `onSave` is injected.
 */

export interface ProductEditorProps {
  readonly initial?: Partial<EditorDraft>;
  readonly categories?: readonly string[];
  /**
   * Provided only on the create screen: the operator picks one warehouse that
   * the initial stock goes into. On the edit screen it is absent, and the stock
   * cell stays a read-only link to the inventory ledger.
   */
  readonly stockLocations?: readonly StockLocationOption[];
  readonly onSave?: (draft: EditorDraft) => void;
  readonly onDiscard?: () => void;
  readonly onUpload?: (file: File) => Promise<string>;
  /**
   * The raw failure from `products.update`, if any. The editor maps it to a row
   * itself because it is the only place that knows the current variant keys.
   */
  readonly saveError?: unknown | null;
}

export interface StockLocationOption {
  readonly id: string;
  readonly name: string;
}

export interface EditorDraft {
  readonly title: string;
  readonly handle: string;
  readonly handleTouched: boolean;
  readonly description: string;
  readonly status: ProductStatus;
  readonly category: string;
  readonly productType: string;
  readonly vendor: string;
  readonly tags: string;
  readonly baseSku: string;
  readonly options: readonly OptionDraft[];
  readonly variants: readonly VariantDraft[];
  readonly images: readonly MediaItem[];
  /** Chosen warehouse for initial stock; empty means "no stock is sent". */
  readonly stockLocationId: string;
}

const EMPTY_DRAFT: EditorDraft = {
  title: "",
  handle: "",
  handleTouched: false,
  description: "",
  status: "draft",
  category: "",
  productType: "",
  vendor: "",
  tags: "",
  baseSku: "",
  options: [],
  variants: [],
  images: [],
  stockLocationId: "",
};

export const ProductEditor = ({
  initial,
  categories = [],
  onSave,
  onDiscard,
  onUpload,
  saveError = null,
  stockLocations,
}: ProductEditorProps): ReactNode => {
  const { t } = useLocale();

  // Object URLs created for the local preview when there is no uploader. They
  // are only reachable while the draft lives, so the unmount cleanup below is
  // the only place that can hand them back.
  const blobUrls = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const url of blobUrls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const [draft, setDraft] = useState<EditorDraft>({
    ...EMPTY_DRAFT,
    ...initial,
  });
  const [savedSnapshot, setSavedSnapshot] = useState<string>(
    JSON.stringify({ ...EMPTY_DRAFT, ...initial }),
  );

  const isDirty = JSON.stringify(draft) !== savedSnapshot;
  const blocker = useUnsavedChanges(isDirty);
  const localErrors = validateVariants(draft.variants);
  const variantError = variantErrorFrom(saveError, draft.variants);
  // A variant-scoped refusal whose row is no longer in the form (the operator
  // renamed an option value, so the old combination vanished) still has to say
  // something: the row it points at does not exist to decorate.
  const genericError =
    saveError === null
      ? null
      : variantError === null
        ? t("products.error_save_failed")
        : variantError.key === null
          ? t(variantError.messageKey)
          : null;
  // A row-level refusal from the server is an error too: it must block Save and
  // mark the row, exactly like a local validation failure.
  // A refusal that could not be pinned to a row still blocks Save: otherwise the
  // operator presses the same button again and gets the same 409.
  const serverBlocked = variantError !== null;
  const errors =
    variantError?.key == null
      ? localErrors
      : {
          ...localErrors,
          [variantError.key]: {
            ...localErrors[variantError.key],
            row: variantError.messageKey,
          },
        };
  const matrix = buildVariantMatrix(
    draft.baseSku,
    draft.options,
    draft.variants,
  );

  const patch = (values: Partial<EditorDraft>): void => {
    setDraft((current) => ({ ...current, ...values }));
  };

  const changeOptions = (options: readonly OptionDraft[]): void => {
    const rebuilt = buildVariantMatrix(draft.baseSku, options, draft.variants);

    patch({ options, variants: rebuilt.variants });
  };

  const changeBaseSku = (value: string): void => {
    patch({ baseSku: value });
    const rebuilt = buildVariantMatrix(value, draft.options, draft.variants);

    patch({ variants: rebuilt.variants });
  };

  const changeVariant = (key: string, values: Partial<VariantDraft>): void => {
    patch({
      variants: draft.variants.map((variant) =>
        variant.key === key ? { ...variant, ...values } : variant,
      ),
    });
  };

  const moveImage = (fromId: string, toId: string): void => {
    const from = draft.images.findIndex((item) => item.id === fromId);
    const to = draft.images.findIndex((item) => item.id === toId);

    if (from < 0 || to < 0) return;

    const next = [...draft.images];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);

    patch({ images: next });
  };

  const discard = (): void => {
    setDraft({ ...EMPTY_DRAFT, ...initial });
    onDiscard?.();
  };

  const save = (): void => {
    if (Object.keys(errors).length > 0) return;
    onSave?.(draft);
    setSavedSnapshot(JSON.stringify(draft));
  };

  return (
    <div data-testid="product-editor" className="flex flex-col gap-4 pb-20">
      <div className="grid gap-4 md:grid-cols-[65%_1fr]">
        <div className="flex flex-col gap-4">
          <GeneralSection
            title={draft.title}
            handle={draft.handle}
            description={draft.description}
            handleTouched={draft.handleTouched}
            t={t}
            onTitleChange={(title) => patch({ title })}
            onHandleChange={(handle) => patch({ handle, handleTouched: true })}
            onDescriptionChange={(description) => patch({ description })}
          />

          <div className="flex flex-col gap-1">
            <label htmlFor="product-base-sku" className="text-sm font-medium">
              {t("products.field_base_sku")}
            </label>
            <input
              id="product-base-sku"
              value={draft.baseSku}
              onChange={(event) => changeBaseSku(event.target.value)}
              className="h-8 w-48 rounded-lg border border-input bg-transparent px-2.5 font-mono text-sm"
            />
          </div>

          <MediaUploader
            items={draft.images}
            t={t}
            onUpload={onUpload}
            // BUG-4: the uploader now hands back the stored URL. Appending it
            // here is what makes the product *have* an image — without it the
            // gallery stayed empty and `toCreateProductInput` sent `media: []`,
            // so the row was saved with the file already in the bucket.
            onUploaded={(_file, url) => {
              setDraft((current) => ({
                ...current,
                images: [
                  ...current.images,
                  {
                    id: url,
                    url,
                    primary: current.images.length === 0,
                  },
                ],
              }));
            }}
            onMove={moveImage}
            onFiles={(files) => {
              const added: MediaItem[] = files.map((file, index) => {
                const url = URL.createObjectURL(file);
                blobUrls.current.push(url);

                return {
                  id: `${file.name}-${index}`,
                  url,
                  primary: draft.images.length === 0 && index === 0,
                };
              });
              patch({ images: [...draft.images, ...added] });
            }}
            onRemove={(id) =>
              patch({ images: draft.images.filter((item) => item.id !== id) })
            }
            onMakePrimary={(id) =>
              patch({
                images: draft.images.map((item) => ({
                  ...item,
                  primary: item.id === id,
                })),
              })
            }
          />

          <OptionsSection
            options={draft.options}
            totalVariants={matrix.total}
            capped={matrix.capped}
            t={t}
            onChange={changeOptions}
          />

          <VariantMatrix
            variants={draft.variants}
            errors={errors}
            t={t}
            onChange={changeVariant}
            stockLocation={
              stockLocations === undefined
                ? undefined
                : {
                    locations: stockLocations,
                    // Default to the first warehouse rather than an empty
                    // select: the operator can still change it.
                    locationId:
                      draft.stockLocationId === ""
                        ? (stockLocations[0]?.id ?? "")
                        : draft.stockLocationId,
                    onLocationChange: (stockLocationId) =>
                      patch({ stockLocationId }),
                  }
            }
          />
        </div>

        <SidebarCards
          status={draft.status}
          category={draft.category}
          productType={draft.productType}
          vendor={draft.vendor}
          tags={draft.tags}
          categories={categories}
          t={t}
          onStatusChange={(status) => patch({ status })}
          onCategoryChange={(category) => patch({ category })}
          onProductTypeChange={(productType) => patch({ productType })}
          onVendorChange={(vendor) => patch({ vendor })}
          onTagsChange={(tags) => patch({ tags })}
        />
      </div>

      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset();
        }}
      >
        <AlertDialogContent data-testid="dirty-exit-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("products.leave_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("products.leave_body")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => blocker.reset()}>
              {t("products.leave_stay")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => blocker.proceed()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("products.leave_confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {genericError ? (
        <p
          role="alert"
          data-testid="editor-save-error"
          className="text-xs text-destructive"
        >
          {genericError}
        </p>
      ) : null}

      <div
        data-testid="product-editor-actions"
        className="fixed inset-x-0 bottom-0 flex items-center justify-end gap-2 border-t border-border bg-surface px-4 py-2"
      >
        <span className="mr-auto text-xs text-fg-secondary">
          {isDirty ? t("products.editor_dirty") : t("products.editor_clean")}
        </span>
        <Button
          variant="ghost"
          onClick={discard}
          disabled={!isDirty}
          data-testid="editor-discard"
        >
          {t("products.editor_discard")}
        </Button>
        <Button
          onClick={save}
          disabled={!isDirty || serverBlocked || Object.keys(errors).length > 0}
          data-testid="editor-save"
        >
          {t("products.editor_save")}
        </Button>
      </div>
    </div>
  );
};
