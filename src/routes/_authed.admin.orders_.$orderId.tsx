import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { OrderDetailPage } from "@/features/orders/detail";
import type { OrderActionState } from "@/features/orders/detail";
import type {
  CancelReason,
  FulfillDraft,
  RefundDraft,
} from "@/features/orders/model";
import {
  archiveErrorKey,
  cancelErrorKey,
  fulfillableLines,
  fulfillErrorKey,
  fulfillItemsOf,
  refundAmountOf,
  refundErrorKey,
  refundRestockOf,
  restockableLines,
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
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";
import { canManageOrders } from "@/orpc/rbac";

/**
 * `/admin/orders/$orderId` — Screen 5 (spec §4.5). One query (`orders.get`)
 * feeds the whole screen: the item snapshots, the addresses, the refunds **and**
 * the shipments, so opening an order is one request whatever has happened to it.
 *
 * The four write paths live here, not in the feature: the dialogs are forms, the
 * route owns the mutations and the invalidation. Every one of them refreshes the
 * detail (status, shipments, refunds) and the list (three status columns) rather
 * than patching a cache by hand.
 */

const IDLE: OrderActionState = { open: false, saving: false, error: null };

const Page = (): ReactNode => {
  const { orderId } = Route.useParams();
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const staff = useStaff();
  const queryClient = useQueryClient();
  const [fulfilling, setFulfilling] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const detail = useQuery(orderDetailQueryOptions(orderId));
  const locations = useQuery(orderLocationsQueryOptions());

  const invalidate = (): void => {
    void queryClient.invalidateQueries({
      queryKey: orderDetailQueryKey(orderId),
    });
    void queryClient.invalidateQueries({ queryKey: orpc.orders.list.key() });
  };

  const fulfill = useMutation({
    ...orpc.orders.fulfill.mutationOptions(),
    onSuccess: () => {
      invalidate();
      setFulfilling(false);
    },
  });

  const refund = useMutation({
    ...orpc.orders.refund.mutationOptions(),
    onSuccess: () => {
      invalidate();
      setRefunding(false);
    },
  });

  const cancel = useMutation({
    ...orpc.orders.cancel.mutationOptions(),
    onSuccess: () => {
      invalidate();
      setCancelling(false);
    },
  });

  const archive = useMutation({
    ...orpc.orders.archive.mutationOptions(),
    onSuccess: () => {
      invalidate();
      setArchiving(false);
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

  const saveRefund = (draft: RefundDraft): void => {
    if (!detail.data) return;

    refund.mutate({
      orderId: detail.data.id,
      amount: refundAmountOf(draft),
      reason: draft.reason,
      restockItems: refundRestockOf(draft, restockableLines(detail.data.items)),
    });
  };

  const saveCancel = (draft: {
    readonly reason: CancelReason;
    readonly refundRemaining: boolean;
  }): void => {
    if (!detail.data) return;

    cancel.mutate({
      orderId: detail.data.id,
      reason: draft.reason,
      refundRemaining: draft.refundRemaining,
    });
  };

  const saveArchive = (): void => {
    if (!detail.data) return;

    archive.mutate({ orderId: detail.data.id });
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
      canManage={canManageOrders(staff.role)}
      fulfil={
        fulfilling
          ? {
              ...IDLE,
              open: true,
              saving: fulfill.isPending,
              error: fulfill.error ? t(fulfillErrorKey(fulfill.error)) : null,
            }
          : IDLE
      }
      refund={
        refunding
          ? {
              ...IDLE,
              open: true,
              saving: refund.isPending,
              error: refund.error ? t(refundErrorKey(refund.error)) : null,
            }
          : IDLE
      }
      cancel={
        cancelling
          ? {
              ...IDLE,
              open: true,
              saving: cancel.isPending,
              error: cancel.error ? t(cancelErrorKey(cancel.error)) : null,
            }
          : IDLE
      }
      archive={
        archiving
          ? {
              ...IDLE,
              open: true,
              saving: archive.isPending,
              error: archive.error ? t(archiveErrorKey(archive.error)) : null,
            }
          : IDLE
      }
      onOpenFulfill={() => setFulfilling(true)}
      onCloseFulfill={() => {
        fulfill.reset();
        setFulfilling(false);
      }}
      onFulfill={saveFulfillment}
      onOpenRefund={() => setRefunding(true)}
      onCloseRefund={() => {
        refund.reset();
        setRefunding(false);
      }}
      onRefund={saveRefund}
      onOpenCancel={() => setCancelling(true)}
      onCloseCancel={() => {
        cancel.reset();
        setCancelling(false);
      }}
      onCancel={saveCancel}
      onOpenArchive={() => setArchiving(true)}
      onCloseArchive={() => {
        archive.reset();
        setArchiving(false);
      }}
      onArchive={saveArchive}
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
  // Both queries the screen mounts, in parallel: the fulfil dialog cannot open
  // before its location list is there, so prefetching only the detail would move
  // the waterfall one render later instead of removing it.
  loader: ({ context, params }) =>
    Promise.all([
      prefetchRouteQuery(
        context.queryClient,
        orderDetailQueryOptions(params.orderId),
      ),
      prefetchRouteQuery(context.queryClient, orderLocationsQueryOptions()),
    ]),
  component: Page,
});
