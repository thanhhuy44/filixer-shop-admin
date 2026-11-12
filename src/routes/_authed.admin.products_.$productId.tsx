import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import {
  toEditorDraft,
  toUpdateProductInput,
} from "@/features/products/adapters";
import { ProductEditor } from "@/features/products/editor";
import type { EditorDraft } from "@/features/products/editor";
import { productDetailQueryOptions } from "@/features/products/query";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";

/**
 * `/admin/products/$productId` — the editor route that Edit and Duplicate were
 * pointing at before it existed. Same component as `/new`; only the seeding and
 * the mutation differ, which is why the mapping lives in `adapters.ts` and is
 * unit-tested rather than buried in this file.
 *
 * One query (`products.get`): the editor seeds its draft once, so a background
 * refetch never overwrites what the operator is typing.
 */
const Page = (): ReactNode => {
  const { productId } = Route.useParams();
  const { t } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const detail = useQuery(productDetailQueryOptions(productId));

  const update = useMutation(
    orpc.products.update.mutationOptions({
      onSuccess: async () => {
        // List keys vary by ?q/?status, so invalidate the whole cache rather
        // than guessing which key the list used.
        await queryClient.invalidateQueries();
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        });
      },
    }),
  );

  if (detail.isError) {
    return (
      <main className="p-6">
        <BackendErrorCard
          t={t}
          isRetrying={detail.isFetching}
          onRetry={() => {
            void detail.refetch();
          }}
        />
      </main>
    );
  }

  if (!detail.data) {
    return (
      <main data-testid="product-editor-loading" className="p-6">
        <span className="text-sm text-fg-secondary">
          {t("products.loading")}
        </span>
      </main>
    );
  }

  const save = (draft: EditorDraft): void => {
    update.mutate(toUpdateProductInput(draft, productId));
  };

  return (
    <ProductEditor
      initial={toEditorDraft(detail.data)}
      productId={productId}
      // The editor turns a variant-scoped refusal into a row message; anything
      // else becomes one line above the action bar.
      saveError={update.error}
      onSave={save}
      onDiscard={() =>
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/products_/$productId")({
  loader: ({ context, params }) =>
    prefetchRouteQuery(
      context.queryClient,
      productDetailQueryOptions(params.productId),
    ),
  component: Page,
});
