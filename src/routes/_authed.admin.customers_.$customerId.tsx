import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import type { AddressDraft } from "@/features/customers/components/address-dialog";
import { CustomerDetailPage } from "@/features/customers/detail";
import { customerErrorKey } from "@/features/customers/model";
import {
  customerDetailQueryKey,
  customerDetailQueryOptions,
} from "@/features/customers/query";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";

/**
 * `/admin/customers/$customerId` — Screen 14 (spec §4.14).
 *
 * One query: `customers.get` returns the profile, `addresses[]` and `notes[]` in
 * the same payload, so the three cards never fan out. Both mutations invalidate
 * that single key — the timeline and the address book are views of the same
 * detail, and a stale note list after writing a note is the exact failure this
 * needs to avoid.
 */

const Page = (): ReactNode => {
  const { customerId } = Route.useParams();
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();

  const detail = useQuery(customerDetailQueryOptions(customerId));

  const invalidateDetail = (): void => {
    void queryClient.invalidateQueries({
      queryKey: customerDetailQueryKey(customerId),
    });
  };

  const addNote = useMutation({
    ...orpc.customers.addNote.mutationOptions(),
    onSuccess: invalidateDetail,
  });

  const addAddress = useMutation({
    ...orpc.customers.addAddress.mutationOptions(),
    onSuccess: invalidateDetail,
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

  if (!detail.data) {
    return (
      <main data-testid="customer-detail-loading" className="p-6">
        <span className="text-sm text-fg-secondary">
          {t("customers.loading")}
        </span>
      </main>
    );
  }

  return (
    <CustomerDetailPage
      customer={detail.data}
      locale={locale}
      saving={addNote.isPending || addAddress.isPending}
      noteError={addNote.error ? t(customerErrorKey(addNote.error)) : null}
      addressError={
        addAddress.error ? t(customerErrorKey(addAddress.error)) : null
      }
      t={t}
      onAddNote={(body) => addNote.mutate({ customerId, body })}
      onAddAddress={(draft: AddressDraft) =>
        addAddress.mutateAsync({ customerId, ...draft })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/customers_/$customerId")({
  loader: ({ context, params }) =>
    prefetchRouteQuery(
      context.queryClient,
      customerDetailQueryOptions(params.customerId),
    ),
  component: Page,
});
