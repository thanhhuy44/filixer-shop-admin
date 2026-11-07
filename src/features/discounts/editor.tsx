import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";
import type { DiscountItem } from "@/orpc/schema/discount";

import { TargetPicker } from "./components/target-picker";
import { DiscountEditorForm } from "./editor-form";
import type { DiscountDraft } from "./editor-model";
import {
  discountErrorKey,
  draftFromDiscount,
  draftStatus,
  emptyDiscountDraft,
  generateCode,
  isDiscountDraftDirty,
  toMutationInput,
  validateDiscountDraft,
} from "./editor-model";

/**
 * Editor container — owns the draft, the three mutations and the delete
 * confirmation. The route stays thin: it decides create vs. edit and hands over
 * the loaded detail.
 *
 * The draft is seeded once (empty, or from the server row) and then belongs to
 * the form; a successful save replaces the `saved` snapshot, which is what makes
 * the sticky footer disappear without a refetch.
 */

export interface DiscountEditorRouteProps {
  readonly mode: "create" | "edit";
  readonly discount?: DiscountItem;
}

export const DiscountEditorRoute = ({
  mode,
  discount,
}: DiscountEditorRouteProps): ReactNode => {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [initial] = useState<DiscountDraft>(() =>
    discount ? draftFromDiscount(discount) : emptyDiscountDraft(),
  );
  const [draft, setDraft] = useState<DiscountDraft>(initial);
  const [saved, setSaved] = useState<DiscountDraft>(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const errors = showErrors ? validateDiscountDraft(draft) : {};
  const dirty = isDiscountDraftDirty(draft, saved);
  const blocker = useUnsavedChanges(dirty);

  const invalidateList = (): void => {
    // Key without `input` is a prefix of every filtered list variant.
    void queryClient.invalidateQueries({
      queryKey: orpc.discounts.list.key(),
    });
  };

  const listSearch = {
    q: "",
    type: "" as const,
    status: "" as const,
    page: 1,
    pageSize: 50,
  };

  const create = useMutation({
    ...orpc.discounts.create.mutationOptions(),
    onSuccess: () => {
      // The save just succeeded, so the draft is no longer unsaved: marking it
      // saved keeps the footer honest, and `ignoreBlocker` is what lets the
      // navigation through — the unsaved-changes guard would otherwise block it
      // and leave the operator on a form that already wrote its row (QC measured
      // exactly that, and a second click then hit CONFLICT on the same code).
      setSaved(draft);
      invalidateList();
      void navigate({
        to: "/admin/discounts",
        search: listSearch,
        ignoreBlocker: true,
      });
    },
  });

  const update = useMutation({
    ...orpc.discounts.update.mutationOptions(),
    onSuccess: () => {
      setSaved(draft);
      invalidateList();
    },
  });

  const remove = useMutation({
    ...orpc.discounts.delete.mutationOptions(),
    onSuccess: () => {
      invalidateList();
      void navigate({
        to: "/admin/discounts",
        search: listSearch,
        // Deleting is a deliberate exit: the draft is irrelevant afterwards.
        ignoreBlocker: true,
      });
    },
  });

  const submit = (): void => {
    setShowErrors(true);

    const found = validateDiscountDraft(draft);

    if (Object.keys(found).length > 0) return;

    if (mode === "create") {
      create.mutate(toMutationInput(draft));
      return;
    }

    if (!discount) return;

    update.mutate({ id: discount.id, ...toMutationInput(draft) });
  };

  const mutationError = create.error ?? update.error ?? remove.error;

  return (
    <>
      <DiscountEditorForm
        mode={mode}
        draft={draft}
        errors={errors}
        dirty={dirty}
        status={draftStatus(draft)}
        saving={create.isPending || update.isPending || remove.isPending}
        error={mutationError ? t(discountErrorKey(mutationError)) : null}
        locale={locale}
        t={t}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onGenerateCode={() =>
          setDraft((current) => ({ ...current, code: generateCode() }))
        }
        onSubmit={submit}
        onCancel={() => {
          if (blocker.status === "blocked") {
            blocker.proceed();
            return;
          }
          void navigate({
            to: "/admin/discounts",
            search: listSearch,
            ignoreBlocker: true,
          });
        }}
        onDelete={mode === "edit" ? () => setConfirmDelete(true) : undefined}
        onPickTargets={() => setPickerOpen(true)}
      />

      <TargetPicker
        open={pickerOpen}
        scope={
          draft.appliesTo === "specific_products"
            ? "specific_products"
            : "specific_collections"
        }
        selected={draft.targetIds}
        t={t}
        onClose={() => setPickerOpen(false)}
        onChange={(ids) =>
          setDraft((current) => ({ ...current, targetIds: ids }))
        }
      />

      <DestructiveConfirm
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("discounts.delete_title")}
        body={t("discounts.delete_body")}
        confirmLabel={t("discounts.delete_action")}
        t={t}
        onConfirm={() => {
          setConfirmDelete(false);
          if (discount) remove.mutate({ id: discount.id });
        }}
      />
    </>
  );
};
