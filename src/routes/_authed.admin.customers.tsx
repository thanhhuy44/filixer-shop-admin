import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  stripSearchParams,
  useNavigate,
} from "@tanstack/react-router";

import { CustomersPage } from "@/features/customers";
import type { AddressDraft } from "@/features/customers/components/address-dialog";
import { AddressDialog } from "@/features/customers/components/address-dialog";
import { NoteDialog } from "@/features/customers/components/note-dialog";
import { customerErrorKey, fullNameOf } from "@/features/customers/model";
import { customersListQueryOptions } from "@/features/customers/query";
import type { CustomerSearch } from "@/features/customers/schema";
import {
  CUSTOMER_SEARCH_DEFAULTS,
  customerSearchFrom,
} from "@/features/customers/schema";
import { BackendErrorCard } from "@/features/shell/components/backend-error-card";
import { useLocale } from "@/i18n/context";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";
import type { CustomerItem } from "@/orpc/schema/customer";

/**
 * `/admin/customers` — Screen 13 (spec §4.13). Thin: URL contract in
 * `schema.ts`, query options in `query.ts`, screens in the feature root.
 *
 * One query is enough: `customers.list` already returns `defaultAddress` for the
 * city column. `fulfillment` never reaches this route (nav hides it and the
 * server answers FORBIDDEN on all six procedures), so the page does not need a
 * read-only variant of itself.
 *
 * The row menu's two dialogs live here: the route owns navigation, the target
 * customer and the mutations, and closes a dialog only after its write resolves
 * — the address bug from #85 was a dialog that stayed open after a success.
 */

const Page = (): ReactNode => {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t, locale } = useLocale();

  const [addressTarget, setAddressTarget] = useState<CustomerItem | null>(null);
  const [noteTarget, setNoteTarget] = useState<CustomerItem | null>(null);

  const list = useQuery(customersListQueryOptions(search));

  const invalidateList = (): void => {
    // Key without `input` is a prefix of every filtered list variant.
    void queryClient.invalidateQueries({
      queryKey: orpc.customers.list.key(),
    });
  };

  const addAddress = useMutation({
    ...orpc.customers.addAddress.mutationOptions(),
    onSuccess: () => {
      invalidateList();
      setAddressTarget(null);
    },
  });

  const addNote = useMutation({
    ...orpc.customers.addNote.mutationOptions(),
    onSuccess: () => {
      invalidateList();
      setNoteTarget(null);
    },
  });

  const setSearch = (patch: Partial<CustomerSearch>): void => {
    void navigate({
      to: "/admin/customers",
      search: { ...search, ...patch },
      replace: true,
    });
  };

  if (list.isError) {
    return (
      <main className="p-6">
        <BackendErrorCard
          t={t}
          isRetrying={list.isFetching}
          onRetry={() => {
            void list.refetch();
          }}
        />
      </main>
    );
  }

  return (
    <>
      <CustomersPage
        search={search}
        customers={list.data?.items ?? []}
        locale={locale}
        total={list.data?.total ?? 0}
        totalPages={list.data?.totalPages ?? 1}
        loading={list.isPending}
        t={t}
        onSearchChange={(q) => setSearch({ q, page: 1 })}
        onTagChange={(tag) => setSearch({ tag, page: 1 })}
        onPageChange={(page) => setSearch({ page })}
        onClearFilters={() =>
          setSearch({
            q: CUSTOMER_SEARCH_DEFAULTS.q,
            tag: CUSTOMER_SEARCH_DEFAULTS.tag,
            page: 1,
          })
        }
        onCreate={() => {
          void navigate({ to: "/admin/customers/new" });
        }}
        onView={(customer) => {
          void navigate({
            to: "/admin/customers/$customerId",
            params: { customerId: customer.id },
          });
        }}
        onAddAddress={(customer) => {
          addAddress.reset();
          setAddressTarget(customer);
        }}
        onAddNote={(customer) => {
          addNote.reset();
          setNoteTarget(customer);
        }}
      />

      <AddressDialog
        // Remount per target and per open, so the form never carries one
        // customer's draft into another's dialog.
        key={`address-${addressTarget?.id ?? "closed"}`}
        open={addressTarget !== null}
        saving={addAddress.isPending}
        error={addAddress.error ? t(customerErrorKey(addAddress.error)) : null}
        t={t}
        onClose={() => setAddressTarget(null)}
        onSave={(draft: AddressDraft) => {
          if (!addressTarget) return;
          addAddress.mutate({ customerId: addressTarget.id, ...draft });
        }}
      />

      <NoteDialog
        key={`note-${noteTarget?.id ?? "closed"}`}
        open={noteTarget !== null}
        customerName={noteTarget ? fullNameOf(noteTarget) : ""}
        saving={addNote.isPending}
        error={addNote.error ? t(customerErrorKey(addNote.error)) : null}
        t={t}
        onClose={() => setNoteTarget(null)}
        onSave={(body) => {
          if (!noteTarget) return;
          addNote.mutate({ customerId: noteTarget.id, body });
        }}
      />
    </>
  );
};

export const Route = createFileRoute("/_authed/admin/customers")({
  validateSearch: customerSearchFrom,
  // Defaults resolved by `validateSearch` would otherwise be written into every
  // URL, so a shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(CUSTOMER_SEARCH_DEFAULTS)],
  },
  // `q`, `tag`, `page` and `pageSize` all reach the factory's input.
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    prefetchRouteQuery(context.queryClient, customersListQueryOptions(deps)),
  component: Page,
});
