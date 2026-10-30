import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useParams } from "@tanstack/react-router";

import { CollectionEditorRoute } from "@/features/collections/editor";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { ShellSkeleton } from "@/features/shell/components/shell-skeleton";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/collections/$collectionId` — edit mode. The detail query runs here and
 * the editor mounts once with that data (`key` resets its state per collection),
 * so the form never has to sync a late response into its own draft.
 */

const Page = (): ReactNode => {
  const { t } = useLocale();
  const { collectionId } = useParams({
    from: "/_authed/admin/collections_/$collectionId",
  });

  const detail = useQuery({
    ...orpc.collections.getCollection.queryOptions({
      input: { id: collectionId, page: 1, limit: 50 },
    }),
    retry: false,
  });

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

  // `isSuccess` narrows `data` to defined, so the editor can take it directly.
  if (!detail.isSuccess) return <ShellSkeleton />;

  return (
    <CollectionEditorRoute
      key={detail.data.id}
      mode="edit"
      detail={detail.data}
    />
  );
};

export const Route = createFileRoute(
  "/_authed/admin/collections_/$collectionId",
)({
  component: Page,
});
