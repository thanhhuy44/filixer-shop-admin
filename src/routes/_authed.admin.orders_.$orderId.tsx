import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { OrderDetailPage } from "@/features/orders/detail";
import { orderDetailQueryOptions } from "@/features/orders/query";
import { ORDER_SEARCH_DEFAULTS } from "@/features/orders/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";

/**
 * `/admin/orders/$orderId` — Screen 5 (spec §4.5), read-only. One query
 * (`orders.get`), which already returns the item snapshots, the addresses and
 * the refunds; the action dialogs land with PR B.
 */

const Page = (): ReactNode => {
  const { orderId } = Route.useParams();
  const { t, locale } = useLocale();
  const navigate = useNavigate();

  const detail = useQuery(orderDetailQueryOptions(orderId));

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
      <main data-testid="order-detail-loading" className="p-6">
        <span className="text-sm text-fg-secondary">{t("orders.loading")}</span>
      </main>
    );
  }

  return (
    <OrderDetailPage
      order={detail.data}
      locale={locale}
      t={t}
      onBack={() => {
        void navigate({
          to: "/admin/orders",
          search: ORDER_SEARCH_DEFAULTS,
        });
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/orders_/$orderId")({
  component: Page,
});
