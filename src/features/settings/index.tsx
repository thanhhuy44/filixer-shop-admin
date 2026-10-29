import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocale } from "@/i18n/context";

import { DestructiveConfirm } from "./components/destructive-confirm";
import { InviteDialog } from "./components/invite-dialog";
import type { InviteValues } from "./components/invite-dialog";
import { StaffTable } from "./components/staff-table";
import { StoreForm } from "./components/store-form";
import { useSettings } from "./context";
import type { StaffMember } from "./model";

/**
 * Store settings — spec §3.2. Horizontal sub-tabs; the Staff tab is the only one
 * with real content today (store/locations/shipping/payments forms belong to the
 * modules that own those contracts, so each shows an honest placeholder instead
 * of fake fields).
 */

const SETTINGS_TABS = [
  ["general", "settings.tab_general"],
  ["locations", "settings.tab_locations"],
  ["shipping", "settings.tab_shipping"],
  ["payments", "settings.tab_payments"],
  ["staff", "settings.tab_staff"],
] as const;

export const SettingsPage = (): ReactNode => {
  const { t } = useLocale();
  const {
    members,
    sortKey,
    sortDirection,
    sortBy,
    invite,
    changeRole,
    remove,
    store,
    saveStore,
  } = useSettings();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<StaffMember | null>(
    null,
  );

  const confirmRemoval = (): void => {
    if (pendingRemoval) remove(pendingRemoval);
    setPendingRemoval(null);
  };

  return (
    <section className="flex flex-col gap-4" data-testid="settings-page">
      <Tabs defaultValue="staff">
        <TabsList>
          {SETTINGS_TABS.map(([value, labelKey]) => (
            <TabsTrigger key={value} value={value}>
              {t(labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="general">
          <StoreForm initialValues={store} t={t} onSubmit={saveStore} />
        </TabsContent>

        {SETTINGS_TABS.filter(
          ([value]) => value !== "staff" && value !== "general",
        ).map(([value, labelKey]) => (
          <TabsContent key={value} value={value}>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{t(labelKey)}</EmptyTitle>
                <EmptyDescription>
                  {t(`settings.tab_pending.${value}`)}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </TabsContent>
        ))}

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
    </section>
  );
};
