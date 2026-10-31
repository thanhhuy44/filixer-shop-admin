import type { ReactNode } from "react";
import { useState } from "react";

import { ArrowLeftIcon, PlusIcon, XIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

import type { CustomerDraft, CustomerDraftErrors } from "./new-model";
import { addTag, CUSTOMER_NOTE_MAX_LENGTH, removeTag } from "./new-model";

/**
 * `/admin/customers/new` — Screen 14 §4.14 (the create variant). Contact card
 * and optional first address on the left, the first care note in the sidebar,
 * and the sticky footer from the editor pattern that appears only once the form
 * is dirty.
 *
 * Everything is one `customers.create` call: the procedure writes customer,
 * address and note in a single transaction, so a half-created customer is not a
 * state this screen can reach.
 */

export interface CustomerNewPageProps {
  readonly draft: CustomerDraft;
  readonly errors: CustomerDraftErrors;
  readonly dirty: boolean;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly t: (key: string) => string;
  readonly onChange: (patch: Partial<CustomerDraft>) => void;
  readonly onAddressChange: (patch: Partial<CustomerDraft["address"]>) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}

export const CustomerNewPage = ({
  draft,
  errors,
  dirty,
  saving = false,
  error = null,
  t,
  onChange,
  onAddressChange,
  onSubmit,
  onCancel,
}: CustomerNewPageProps): ReactNode => {
  // Local interactive state only: the tag being typed is not part of the record
  // until Enter turns it into one.
  const [tagInput, setTagInput] = useState("");

  const commitTag = (): void => {
    const next = addTag(draft.tags, tagInput);

    if (next !== draft.tags) onChange({ tags: next });
    setTagInput("");
  };

  return (
    <main data-testid="customer-new" className="flex flex-col gap-4 p-6 pb-24">
      <header className="flex items-start gap-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("customers.back_to_directory")}
          onClick={onCancel}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-foreground">
            {t("customers.new_title")}
          </h1>
          <p className="text-sm text-fg-secondary">
            {t("customers.new_subtitle")}
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("customers.section_contact")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="customer-first-name">
                    {t("customers.first_name")}
                  </FieldLabel>
                  <Input
                    id="customer-first-name"
                    data-testid="customer-first-name"
                    value={draft.firstName}
                    onChange={(event) =>
                      onChange({ firstName: event.target.value })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="customer-last-name">
                    {t("customers.last_name")}
                  </FieldLabel>
                  <Input
                    id="customer-last-name"
                    data-testid="customer-last-name"
                    value={draft.lastName}
                    onChange={(event) =>
                      onChange({ lastName: event.target.value })
                    }
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="customer-email">
                  {t("customers.email")}
                </FieldLabel>
                <Input
                  id="customer-email"
                  data-testid="customer-email"
                  type="email"
                  className="font-mono"
                  value={draft.email}
                  onChange={(event) => onChange({ email: event.target.value })}
                />
                {errors.email ? (
                  <FieldError data-testid="customer-email-error">
                    {t(errors.email)}
                  </FieldError>
                ) : null}
              </Field>

              <Field>
                <FieldLabel htmlFor="customer-phone">
                  {t("customers.phone")}
                </FieldLabel>
                <Input
                  id="customer-phone"
                  data-testid="customer-phone"
                  type="tel"
                  className="font-mono"
                  value={draft.phone}
                  onChange={(event) => onChange({ phone: event.target.value })}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="customer-tag-input">
                  {t("customers.tags_label")}
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <Input
                    id="customer-tag-input"
                    data-testid="customer-tag-input"
                    value={tagInput}
                    placeholder={t("customers.tags_hint")}
                    onChange={(event) => setTagInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      // Enter adds a tag instead of submitting the form: the
                      // form is submitted by the footer button only.
                      event.preventDefault();
                      commitTag();
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="customer-tag-add"
                    disabled={tagInput.trim() === ""}
                    onClick={commitTag}
                  >
                    <PlusIcon aria-hidden="true" />
                    {t("customers.tags_add")}
                  </Button>
                </div>
                {draft.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {draft.tags.map((tag) => (
                      <Badge
                        key={tag}
                        variant="outline"
                        className="rounded border-border bg-muted px-1.5 py-0.5 text-xs font-normal text-fg-secondary"
                      >
                        {tag}
                        <button
                          type="button"
                          aria-label={`${t("customers.tags_remove")}: ${tag}`}
                          className="ml-1 text-fg-secondary hover:text-foreground"
                          onClick={() =>
                            onChange({ tags: removeTag(draft.tags, tag) })
                          }
                        >
                          <XIcon aria-hidden="true" className="size-3" />
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </Field>

              {errors.contact ? (
                <p
                  role="alert"
                  data-testid="customer-contact-error"
                  className="text-xs text-destructive"
                >
                  {t(errors.contact)}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t("customers.section_first_address")}</CardTitle>
              <label className="flex items-center gap-2 text-xs text-fg-secondary">
                <Switch
                  data-testid="customer-address-toggle"
                  checked={draft.withAddress}
                  onCheckedChange={(checked) =>
                    onChange({ withAddress: checked })
                  }
                />
                {t("customers.address_toggle")}
              </label>
            </CardHeader>
            {draft.withAddress ? (
              <CardContent className="flex flex-col gap-4">
                <Field>
                  <FieldLabel htmlFor="customer-address-line1">
                    {t("customers.address_line1")}
                  </FieldLabel>
                  <Input
                    id="customer-address-line1"
                    data-testid="customer-address-line1"
                    value={draft.address.addressLine1}
                    onChange={(event) =>
                      onAddressChange({ addressLine1: event.target.value })
                    }
                  />
                  {errors.addressLine1 ? (
                    <FieldError data-testid="customer-address-line1-error">
                      {t(errors.addressLine1)}
                    </FieldError>
                  ) : null}
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="customer-address-city">
                      {t("customers.address_city")}
                    </FieldLabel>
                    <Input
                      id="customer-address-city"
                      data-testid="customer-address-city"
                      value={draft.address.city}
                      onChange={(event) =>
                        onAddressChange({ city: event.target.value })
                      }
                    />
                    {errors.addressCity ? (
                      <FieldError data-testid="customer-address-city-error">
                        {t(errors.addressCity)}
                      </FieldError>
                    ) : null}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="customer-address-province">
                      {t("customers.address_province")}
                    </FieldLabel>
                    <Input
                      id="customer-address-province"
                      data-testid="customer-address-province"
                      value={draft.address.province}
                      onChange={(event) =>
                        onAddressChange({ province: event.target.value })
                      }
                    />
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="customer-address-phone">
                    {t("customers.address_phone")}
                  </FieldLabel>
                  <Input
                    id="customer-address-phone"
                    data-testid="customer-address-phone"
                    type="tel"
                    className="font-mono"
                    value={draft.address.phone}
                    onChange={(event) =>
                      onAddressChange({ phone: event.target.value })
                    }
                  />
                </Field>
              </CardContent>
            ) : (
              <CardContent>
                <p
                  data-testid="customer-address-off"
                  className="text-xs text-fg-secondary"
                >
                  {t("customers.address_skipped")}
                </p>
              </CardContent>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("customers.section_first_note")}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Textarea
                data-testid="customer-note"
                aria-label={t("customers.section_first_note")}
                rows={6}
                maxLength={CUSTOMER_NOTE_MAX_LENGTH}
                value={draft.note}
                placeholder={t("customers.note_placeholder")}
                onChange={(event) => onChange({ note: event.target.value })}
              />
              <span className="self-end font-mono text-xs text-fg-secondary">
                {draft.note.length} / {CUSTOMER_NOTE_MAX_LENGTH}
              </span>
              {errors.note ? (
                <FieldError data-testid="customer-note-error">
                  {t(errors.note)}
                </FieldError>
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>

      {error ? (
        <p
          role="alert"
          data-testid="customer-save-error"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      {dirty ? (
        <div
          data-testid="customer-new-footer"
          className="fixed inset-x-0 bottom-0 flex items-center justify-between gap-3 border-t border-border bg-card px-6 py-3"
        >
          <span className="text-xs text-fg-secondary">
            {t("customers.unsaved")}
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onCancel} disabled={saving}>
              {t("customers.cancel")}
            </Button>
            <Button
              data-testid="customer-save"
              onClick={onSubmit}
              disabled={saving}
            >
              {t("customers.save_customer")}
            </Button>
          </div>
        </div>
      ) : null}
    </main>
  );
};
