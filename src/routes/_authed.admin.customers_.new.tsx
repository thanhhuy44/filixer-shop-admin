import type { ReactNode } from "react";
import { useState } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { customerErrorKey } from "@/features/customers/model";
import { CustomerNewPage } from "@/features/customers/new";
import type { CustomerDraft } from "@/features/customers/new-model";
import {
  emptyCustomerDraft,
  isCustomerDraftDirty,
  toCreateInput,
  validateCustomerDraft,
} from "@/features/customers/new-model";
import { CUSTOMER_SEARCH_DEFAULTS } from "@/features/customers/schema";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";

/**
 * `/admin/customers/new` — Screen 14 §4.14, create variant.
 *
 * One mutation: `customers.create` takes contact details, the optional first
 * address and the optional first note, and writes them in one transaction. On
 * success the route replaces the history entry with the new customer's detail
 * page, so Back returns to the directory instead of to a form that would create
 * a duplicate on submit.
 */

const Page = (): ReactNode => {
  const { t } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [draft, setDraft] = useState<CustomerDraft>(emptyCustomerDraft);
  // Errors appear after the first submit attempt, not while the operator is
  // still filling the first field.
  const [showErrors, setShowErrors] = useState(false);

  const errors = showErrors ? validateCustomerDraft(draft) : {};
  const dirty = isCustomerDraftDirty(draft);

  const create = useMutation({
    ...orpc.customers.create.mutationOptions(),
    onSuccess: (created) => {
      // Key without `input` is a prefix of every filtered list, so the new row
      // is there whichever filters the operator had applied.
      void queryClient.invalidateQueries({
        queryKey: orpc.customers.list.key(),
      });
      void navigate({
        to: "/admin/customers/$customerId",
        params: { customerId: created.id },
        replace: true,
      });
    },
  });

  const submit = (): void => {
    setShowErrors(true);

    const found = validateCustomerDraft(draft);

    if (Object.keys(found).length > 0) return;

    create.mutate(toCreateInput(draft));
  };

  return (
    <CustomerNewPage
      draft={draft}
      errors={errors}
      dirty={dirty}
      saving={create.isPending}
      error={create.error ? t(customerErrorKey(create.error)) : null}
      t={t}
      onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      onAddressChange={(patch) =>
        setDraft((current) => ({
          ...current,
          address: { ...current.address, ...patch },
        }))
      }
      onSubmit={submit}
      onCancel={() => {
        void navigate({
          to: "/admin/customers",
          search: CUSTOMER_SEARCH_DEFAULTS,
        });
      }}
    />
  );
};

export const Route = createFileRoute("/_authed/admin/customers_/new")({
  component: Page,
});
