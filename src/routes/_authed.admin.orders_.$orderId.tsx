import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { OrderDetailPage } from "@/features/orders/detail";
import type { FulfillDraft } from "@/features/orders/model";
import {
  fulfillableLines,
  fulfillErrorKey,
  fulfillItemsOf,
} from "@/features/orders/model";
import {
  orderDetailQueryKey,
  orderDetailQueryOptions,
  orderLocationsQueryOptions,
} from "@/features/orders/query";
import { ORDER_SEARCH_DEFAULTS } from "@/features/orders/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { can, useStaff } from "@/features/shell/context";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/orders/$orderId` — Screen 5 (spec §4.5). One query (`orders.get`)
 * feeds the whole screen: the item snapshots, the addresses, the refunds **and**
 * the shipments, so opening an order is one request whatever has happened to it.
 *
 * The fulfil mutation lives here, not in the feature: the dialog is a form, the
 * route owns the write, and the invalidation is the route's business. Cancel,
 * refund and archive are deliberately absent until the refund cap is signed off.
 */

const Page = (): ReactNode => {
  const { orderId } = Route.useParams();
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const staff = useStaff();
  const queryClient = useQueryClient();
  const [fulfilling, setFulfilling] = useState(false);

  const detail = useQuery(orderDetailQueryOptions(orderId));
  const locations = useQuery(orderLocationsQueryOptions());

  const fulfill = useMutation({
    ...orpc.orders.fulfill.mutationOptions(),
    onSuccess: () => {
      // The write changes the detail (a new shipment, a new fulfilment status)
      // and the list (the fulfilment column), so both are refreshed instead of
      // patched by hand.
      void queryClient.invalidateQueries({
        queryKey: orderDetailQueryKey(orderId),
      });
      void queryClient.invalidateQueries({ queryKey: orpc.orders.list.key() });
      setFulfilling(false);
    },
  });

  const saveFulfillment = (draft: FulfillDraft): void => {
    if (!detail.data) return;

    fulfill.mutate({
      orderId: detail.data.id,
      locationId: draft.locationId,
      trackingCompany: draft.trackingCompany,
      trackingNumber: draft.trackingNumber,
      items: fulfillItemsOf(draft, fulfillableLines(detail.data.items)),
    });
  };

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
      locations={locations.data ?? []}
      locale={locale}
      t={t}
      canWrite={can(staff, "orders:write")}
      fulfilling={fulfilling}
      fulfillSaving={fulfill.isPending}
      fulfillError={fulfill.error ? t(fulfillErrorKey(fulfill.error)) : null}
      onOpenFulfill={() => setFulfilling(true)}
      onCloseFulfill={() => {
        fulfill.reset();
        setFulfilling(false);
      }}
      onFulfill={saveFulfillment}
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
