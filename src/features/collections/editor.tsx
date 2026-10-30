import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { can, useStaff } from "@/features/shell/staff-context";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";
import type { CollectionDetail } from "@/orpc/schema/collection";

import { CollectionEditor } from "./components/form/editor";
import type { PickerProduct } from "./components/product-picker";
import type { CollectionDraft } from "./editor-model";
import {
  canPreview,
  draftFromCollection,
  emptyCollectionDraft,
  toMutationInput,
  validateDraft,
} from "./editor-model";

/**
 * Editor container — owns the draft, the picker query, the debounced rule
 * preview and the three mutations. The route stays thin: it decides create vs.
 * edit and hands over the loaded detail.
 *
 * The draft is seeded once from the server data (or empty) and then belongs to
 * the form; a successful save replaces the `saved` snapshot, which is what makes
 * the sticky footer disappear without a refetch.
 */

const PREVIEW_DEBOUNCE_MS = 350;
const PICKER_PAGE_SIZE = 20;
const LIST_KEY = { page: 1, limit: 50 };

export interface CollectionEditorRouteProps {
  readonly mode: "create" | "edit";
  readonly detail?: CollectionDetail;
}

export const CollectionEditorRoute = ({
  mode,
  detail,
}: CollectionEditorRouteProps): ReactNode => {
  const { t } = useLocale();
  const navigate = useNavigate();
  const staff = useStaff();
  const queryClient = useQueryClient();

  const [initial] = useState<CollectionDraft>(() =>
    detail
      ? draftFromCollection(
          detail,
          detail.rules,
          detail.products.items.map((product) => product.id),
        )
      : emptyCollectionDraft(),
  );
  const [draft, setDraft] = useState<CollectionDraft>(initial);
  const [saved, setSaved] = useState<CollectionDraft>(initial);
  const [pickerQuery, setPickerQuery] = useState("");
  const [debouncedRules, setDebouncedRules] = useState(draft.rules);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canWrite = can(staff, "collections:write");
  const errors = showErrors ? validateDraft(draft) : {};

  const picker = useQuery({
    ...orpc.products.listProducts.queryOptions({
      input: {
        page: 1,
        limit: PICKER_PAGE_SIZE,
        status: "all",
        q: pickerQuery,
      },
    }),
    enabled: canWrite,
    retry: false,
  });

  const preview = useQuery({
    ...orpc.collections.previewCollectionRule.queryOptions({
      input: {
        rules: debouncedRules.map((rule) => ({
          column: rule.column,
          relation: rule.relation,
          condition: rule.condition,
        })),
        rulesMatchPolicy: draft.rulesMatchPolicy,
        sampleLimit: 0,
      },
    }),
    enabled: canWrite && canPreview({ ...draft, rules: debouncedRules }),
    retry: false,
  });

  const create = useMutation({
    ...orpc.collections.createCollection.mutationOptions(),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({
        queryKey: orpc.collections.listCollections.queryKey({
          input: { ...LIST_KEY, type: "all", status: "all", q: "" },
        }),
      });
      void navigate({
        to: "/admin/collections/$collectionId",
        params: { collectionId: created.id },
        replace: true,
      });
    },
  });

  const update = useMutation({
    ...orpc.collections.updateCollection.mutationOptions(),
    onSuccess: () => {
      setSaved(draft);
      void queryClient.invalidateQueries({
        queryKey: orpc.collections.listCollections.queryKey({
          input: { ...LIST_KEY, type: "all", status: "all", q: "" },
        }),
      });
    },
  });

  const remove = useMutation({
    ...orpc.collections.deleteCollection.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.collections.listCollections.queryKey({
          input: { ...LIST_KEY, type: "all", status: "all", q: "" },
        }),
      });
      void navigate({
        to: "/admin/collections",
        search: { q: "", type: "all", status: "all" },
      });
    },
  });

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedRules(draft.rules),
      PREVIEW_DEBOUNCE_MS,
    );

    return () => clearTimeout(timer);
  }, [draft.rules]);

  const pickerProducts: readonly PickerProduct[] = (
    picker.data?.items ?? []
  ).map((product) => ({
    id: product.id,
    title: product.title,
    sku: product.sku,
    priceMin: product.priceMin,
    thumbnailUrl: product.thumbnailUrl,
  }));

  const save = (): void => {
    if (Object.keys(validateDraft(draft)).length > 0) {
      setShowErrors(true);
      return;
    }

    const input = toMutationInput(draft);

    if (mode === "edit" && detail) {
      update.mutate({ id: detail.id, ...input });
      return;
    }

    create.mutate(input);
  };

  return (
    <>
      <CollectionEditor
        draft={draft}
        saved={saved}
        errors={errors}
        canWrite={canWrite}
        isNew={mode === "create"}
        isSaving={create.isPending || update.isPending}
        previewCount={preview.data?.count ?? null}
        previewPending={preview.isFetching}
        pickerProducts={pickerProducts}
        pickerLoading={picker.isPending}
        onDraftChange={setDraft}
        onSave={save}
        onCancel={() => {
          setDraft(saved);
          setShowErrors(false);
        }}
        onDelete={() => setConfirmDelete(true)}
        onPickerSearch={setPickerQuery}
        onPickerAdd={(productIds) => {
          setDraft((current) => ({
            ...current,
            productIds: [
              ...current.productIds,
              ...productIds.filter((id) => !current.productIds.includes(id)),
            ],
          }));
        }}
      />

      <DestructiveConfirm
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("collections.delete_title")}
        body={`${draft.title} — ${t("collections.delete_body")}`}
        confirmLabel={t("collections.delete_confirm")}
        t={t}
        onConfirm={() => {
          if (detail) remove.mutate({ id: detail.id });
          setConfirmDelete(false);
        }}
      />
    </>
  );
};
