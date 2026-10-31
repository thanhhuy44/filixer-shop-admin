import type { ReactNode } from "react";
import { useState } from "react";

import { MapPinIcon, PlusIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CustomerDetail } from "@/orpc/schema/customer";

import type { AddressDraft } from "./components/address-dialog";
import { AddressDialog } from "./components/address-dialog";
import { NoteTimeline } from "./components/note-timeline";
import { formatSpent, fullNameOf, initialsOf } from "./model";

/**
 * Customer detail — Screen 14 §4.14. Two thirds of content (profile, address
 * book, notes timeline) and one third of context (lifecycle numbers), and no
 * query: the route fetches the single detail payload, which already carries
 * `addresses[]` and `notes[]`, so the screen never fans out per card.
 */

export interface CustomerDetailPageProps {
  readonly customer: CustomerDetail;
  readonly locale: string;
  readonly saving?: boolean;
  readonly noteError?: string | null;
  readonly addressError?: string | null;
  readonly t: (key: string) => string;
  readonly onAddNote: (body: string) => void;
  readonly onAddAddress: (draft: AddressDraft) => Promise<unknown>;
}

export const CustomerDetailPage = ({
  customer,
  locale,
  saving = false,
  noteError = null,
  addressError = null,
  t,
  onAddNote,
  onAddAddress,
}: CustomerDetailPageProps): ReactNode => {
  const [addressOpen, setAddressOpen] = useState(false);
  const name = fullNameOf(customer);

  /**
   * One save, one address. The dialog used to stay open with its form intact
   * after a successful write, so a second click inserted the same address again
   * — the server demoted the first row to non-default and nothing on screen
   * said so. Closing only after the write resolves keeps a refused save visible
   * with the message the route hands down through `addressError`.
   */
  const submitAddress = async (draft: AddressDraft): Promise<void> => {
    try {
      await onAddAddress(draft);
      setAddressOpen(false);
    } catch {
      // The rejection is already rendered: the route owns the mutation and
      // passes its error down as `addressError`, so the dialog stays open.
    }
  };

  return (
    <main data-testid="customer-detail" className="flex flex-col gap-4 p-6">
      <header className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-full border border-border/40 bg-muted text-sm font-semibold text-foreground"
        >
          {initialsOf(name)}
        </span>
        <div className="flex flex-col">
          <h1 className="text-lg font-semibold text-foreground">
            {name === "" ? t("customers.unnamed") : name}
          </h1>
          <p className="font-mono text-xs text-muted-foreground">
            {customer.email ?? t("customers.no_email")}
            {customer.phone ? ` · ${customer.phone}` : ""}
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("customers.section_profile")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <div className="flex flex-wrap gap-1">
                {customer.tags.length === 0 ? (
                  <span className="text-xs text-fg-secondary">
                    {t("customers.no_tags")}
                  </span>
                ) : (
                  customer.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="rounded border-border bg-muted px-1.5 py-0.5 text-xs font-normal text-fg-secondary"
                    >
                      {tag}
                    </Badge>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t("customers.section_addresses")}</CardTitle>
              <Button
                size="sm"
                variant="outline"
                data-testid="address-open"
                onClick={() => setAddressOpen(true)}
              >
                <PlusIcon aria-hidden="true" />
                {t("customers.address_add")}
              </Button>
            </CardHeader>
            <CardContent>
              {customer.addresses.length === 0 ? (
                <p
                  data-testid="addresses-empty"
                  className="text-xs text-fg-secondary"
                >
                  {t("customers.addresses_empty")}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {customer.addresses.map((address) => (
                    <li
                      key={address.id}
                      data-testid="address-item"
                      className="flex items-start justify-between gap-3 text-sm"
                    >
                      <span className="flex items-start gap-2">
                        <MapPinIcon
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-fg-secondary"
                        />
                        <span>
                          {address.addressLine1}, {address.city}
                          {address.province ? `, ${address.province}` : ""}
                        </span>
                      </span>
                      {address.isDefault ? (
                        <Badge
                          variant="outline"
                          className="shrink-0 rounded border-accent/40 bg-accent-soft px-1.5 py-0.5 text-xs text-accent"
                        >
                          {t("customers.address_default")}
                        </Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("customers.section_notes")}</CardTitle>
            </CardHeader>
            <CardContent>
              <NoteTimeline
                notes={customer.notes}
                locale={locale}
                saving={saving}
                error={noteError}
                t={t}
                onSubmit={onAddNote}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("customers.section_lifecycle")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-fg-secondary">
                  {t("customers.col_orders")}
                </span>
                <span className="font-mono font-semibold text-foreground">
                  {customer.totalOrders}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-secondary">
                  {t("customers.col_spent")}
                </span>
                <span className="font-mono font-semibold text-foreground">
                  {formatSpent(customer.totalSpent, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fg-secondary">
                  {t("customers.since")}
                </span>
                <span className="font-mono text-xs text-foreground">
                  {new Intl.DateTimeFormat(
                    locale === "vi" ? "vi-VN" : "en-US",
                    { dateStyle: "short" },
                  ).format(new Date(customer.createdAt))}
                </span>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      <AddressDialog
        // Remounting on open is React's documented way to reset a form
        // (react.dev "Resetting a form with a key"): a reopened dialog starts
        // empty instead of re-offering the address just saved.
        key={addressOpen ? "open" : "closed"}
        open={addressOpen}
        saving={saving}
        error={addressError}
        t={t}
        onClose={() => setAddressOpen(false)}
        onSave={submitAddress}
      />
    </main>
  );
};
