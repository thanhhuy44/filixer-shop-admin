import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { DiscountEditorRoute } from "@/features/discounts/editor";
import { discountDetailQueryOptions } from "@/features/discounts/query";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";

/**
 * `/admin/discounts/$discountId` — Screen 6 §4.6, edit variant. One query
 * (`discounts.get`); the container seeds its draft from that row once, so a
 * background refetch never overwrites what the operator is typing.
 */

const Page = (): ReactNode => {
  const { discountId } = Route.useParams();
  const { t } = useLocale();

  const detail = useQuery(discountDetailQueryOptions(discountId));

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
      <main data-testid="discount-editor-loading" className="p-6">
        <span className="text-sm text-fg-secondary">
          {t("discounts.loading")}
        </span>
      </main>
    );
  }

  return <DiscountEditorRoute mode="edit" discount={detail.data} />;
};

export const Route = createFileRoute("/_authed/admin/discounts_/$discountId")({
  loader: ({ context, params }) =>
    prefetchRouteQuery(
      context.queryClient,
      discountDetailQueryOptions(params.discountId),
    ),
  component: Page,
});
