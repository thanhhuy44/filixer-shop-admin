import { useState } from "react";
import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStaff } from "@/features/shell/context";
import { useLocale } from "@/i18n/context";
import { orpc } from "@/orpc/client";
import { canManageStoreFinancials } from "@/orpc/rbac";
import type { PaymentProvider } from "@/orpc/schema/payment";

import { InviteDialog } from "./components/invite-dialog";
import { PaymentProviders } from "./components/payment-providers";
import { ShippingZones } from "./components/shipping-zones";
import { StaffTable } from "./components/staff-table";
import { TaxRules } from "./components/tax-rules";
import { useSettings } from "./context";
import { ratePayloadOf, settingsErrorKey, taxPayloadOf } from "./model";
import type { RateDraft, StaffMember, TaxDraft } from "./model";
import {
  paymentMethodsQueryKey,
  paymentMethodsQueryOptions,
  shippingRatesQueryKey,
  shippingRatesQueryOptions,
  shippingZonesQueryKey,
  shippingZonesQueryOptions,
  taxRatesQueryKey,
  taxRatesQueryOptions,
} from "./query";
import { SETTINGS_TAB_KEYS, SETTINGS_TABS } from "./schema";
import type { InviteValues, SettingsSearch } from "./schema";

/**
 * Store settings — spec §3.2 and §4.17. Horizontal sub-tabs, URL-driven
 * (`?tab=`), so a link to the tax table is a link to the tax table.
 *
 * `general` and `locations` stay honest placeholders: they belong to modules
 * that own their contracts. `shipping`, `tax` and `payments` are real, and they
 * are filtered **out** of the placeholder loop — leaving them in would render two
 * `TabsContent` blocks with the same value and Base UI would paint both.
 */

interface PendingDelete {
  readonly kind: "rate" | "tax";
  readonly id: string;
}

export interface SettingsPageProps {
  readonly search: SettingsSearch;
  /** The route owns navigation; the feature stays a view. */
  readonly onTabChange: (tab: SettingsSearch["tab"]) => void;
}

export const SettingsPage = ({
  search,
  onTabChange,
}: SettingsPageProps): ReactNode => {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();
  /**
   * The server makes payment configuration owner-only (`canManageStoreFinancials`,
   * TASK-15.10). The same predicate is imported here rather than a new permission
   * string, so the form cannot drift from the guard that rejects the write.
   */
  const staff = useStaff();
  const canManagePaymentConfig = canManageStoreFinancials(staff.role);
  const {
    members,
    sortKey,
    sortDirection,
    sortBy,
    invite,
    changeRole,
    remove,
  } = useSettings();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<StaffMember | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null,
  );

  const zones = useQuery(shippingZonesQueryOptions());
  const rates = useQuery(shippingRatesQueryOptions());
  const taxRates = useQuery(taxRatesQueryOptions());
  const methods = useQuery(paymentMethodsQueryOptions());

  const invalidateRates = (): void => {
    void queryClient.invalidateQueries({ queryKey: shippingRatesQueryKey() });
    void queryClient.invalidateQueries({ queryKey: shippingZonesQueryKey() });
  };

  const invalidateTax = (): void => {
    void queryClient.invalidateQueries({ queryKey: taxRatesQueryKey() });
  };

  const createZone = useMutation({
    ...orpc.shipping.createZone.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: shippingZonesQueryKey() });
    },
  });

  const createRate = useMutation({
    ...orpc.shipping.createRate.mutationOptions(),
    onSuccess: invalidateRates,
  });

  const updateRate = useMutation({
    ...orpc.shipping.updateRate.mutationOptions(),
    onSuccess: invalidateRates,
  });

  const deleteRate = useMutation({
    ...orpc.shipping.deleteRate.mutationOptions(),
    onSuccess: invalidateRates,
  });

  const createTax = useMutation({
    ...orpc.tax.createRate.mutationOptions(),
    onSuccess: invalidateTax,
  });

  const updateTax = useMutation({
    ...orpc.tax.updateRate.mutationOptions(),
    onSuccess: invalidateTax,
  });

  const deleteTax = useMutation({
    ...orpc.tax.deleteRate.mutationOptions(),
    onSuccess: invalidateTax,
  });

  const updateMethod = useMutation({
    ...orpc.payments.updateMethod.mutationOptions(),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: paymentMethodsQueryKey(),
      });
    },
  });

  const confirmRemoval = (): void => {
    if (pendingRemoval) remove(pendingRemoval);
    setPendingRemoval(null);
  };

  const confirmDelete = (): void => {
    if (!pendingDelete) return;

    if (pendingDelete.kind === "rate") {
      deleteRate.mutate({ id: pendingDelete.id });
    } else {
      deleteTax.mutate({ id: pendingDelete.id });
    }

    setPendingDelete(null);
  };

  const rateError = createRate.error ?? updateRate.error ?? deleteRate.error;
  const taxError = createTax.error ?? updateTax.error ?? deleteTax.error;
  const zoneError = createZone.error ?? rateError;
  const savingRates =
    createZone.isPending ||
    createRate.isPending ||
    updateRate.isPending ||
    deleteRate.isPending;

  return (
    <section className="flex flex-col gap-4" data-testid="settings-page">
      {/* The page had only tab labels; nothing named the screen (TASK-15.11). */}
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-foreground">
          {t("settings.title")}
        </h1>
      </header>

      <Tabs
        value={search.tab}
        onValueChange={(value) => onTabChange(value as SettingsSearch["tab"])}
      >
        {/*
         * TASK-15.12: six tabs are wider than 390px (measured 405px), which made
         * the whole page scroll sideways. The strip is capped at its parent and
         * scrolls inside itself; `justify-start` keeps the first tab reachable —
         * with `justify-center` the overflow is split to both sides and the first
         * tabs cannot be scrolled back into view. At desktop the list keeps its
         * `w-fit` width, so nothing changes there.
         */}
        <TabsList className="max-w-full justify-start overflow-x-auto">
          {SETTINGS_TABS.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(SETTINGS_TAB_KEYS[value])}
            </TabsTrigger>
          ))}
        </TabsList>

        {SETTINGS_TABS.filter(
          (value) => value === "general" || value === "locations",
        ).map((value) => (
          <TabsContent key={value} value={value}>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{t(SETTINGS_TAB_KEYS[value])}</EmptyTitle>
                <EmptyDescription>
                  {t(`settings.tab_pending.${value}`)}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TabsContent>
        ))}

        <TabsContent value="shipping">
          <ShippingZones
            zones={zones.data ?? []}
            rates={rates.data ?? []}
            locale={locale}
            t={t}
            saving={savingRates}
            error={zoneError ? t(settingsErrorKey(zoneError)) : null}
            onCreateZone={(input) =>
              createZone.mutate({
                name: input.name,
                countries: [...input.countries],
              })
            }
            onSaveRate={(zoneId, rateId, draft: RateDraft) => {
              const payload = ratePayloadOf(draft);

              if (rateId === null) {
                createRate.mutate({ zoneId, ...payload });
              } else {
                updateRate.mutate({ id: rateId, ...payload });
              }
            }}
            onDeleteRate={(id) => setPendingDelete({ kind: "rate", id })}
          />
        </TabsContent>

        <TabsContent value="tax">
          <TaxRules
            rates={taxRates.data ?? []}
            t={t}
            saving={
              createTax.isPending || updateTax.isPending || deleteTax.isPending
            }
            error={taxError ? t(settingsErrorKey(taxError)) : null}
            onSave={(taxId, draft: TaxDraft) => {
              const payload = taxPayloadOf(draft);

              if (taxId === null) {
                createTax.mutate(payload);
              } else {
                updateTax.mutate({ id: taxId, ...payload });
              }
            }}
            onDelete={(id) => setPendingDelete({ kind: "tax", id })}
          />
        </TabsContent>

        <TabsContent value="payments">
          <PaymentProviders
            methods={methods.data ?? []}
            t={t}
            readOnly={!canManagePaymentConfig}
            saving={updateMethod.isPending}
            error={
              updateMethod.error
                ? t(settingsErrorKey(updateMethod.error))
                : null
            }
            onUpdate={(provider: PaymentProvider, patch) =>
              updateMethod.mutate({ provider, ...patch })
            }
          />
        </TabsContent>

        <TabsContent value="staff" className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">
              {t("settings.staff_heading")}
            </h2>
            <Button size="sm" onClick={() => setInviteOpen(true)}>
              {t("settings.invite_member")}
            </Button>
          </div>

          <StaffTable
            members={members}
            sortKey={sortKey}
            sortDirection={sortDirection}
            t={t}
            onSort={sortBy}
            onChangeRole={(member, role) => changeRole(member.email, role)}
            onRemove={(member) => setPendingRemoval(member)}
          />
        </TabsContent>
      </Tabs>

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        t={t}
        onInvite={(values: InviteValues) => invite(values)}
      />

      <DestructiveConfirm
        open={pendingRemoval !== null}
        onOpenChange={(next) => {
          if (!next) setPendingRemoval(null);
        }}
        title={t("settings.remove_title")}
        body={t("settings.remove_body")}
        confirmLabel={t("settings.remove_member")}
        t={t}
        onConfirm={confirmRemoval}
      />

      <DestructiveConfirm
        open={pendingDelete !== null}
        onOpenChange={(next) => {
          if (!next) setPendingDelete(null);
        }}
        title={t("settings.delete_title")}
        body={
          pendingDelete?.kind === "tax"
            ? t("settings.delete_body_tax")
            : t("settings.delete_body_rate")
        }
        confirmLabel={t("settings.delete_confirm")}
        t={t}
        onConfirm={confirmDelete}
      />
    </section>
  );
};
