import type { ReactNode } from "react";
import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { LockIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import type { CampaignStatus } from "@/orpc/schema/campaign";

import { STATUS_TONE, statusLabelKey } from "../model";
import { CAMPAIGN_STATUS_FILTERS, campaignFormSchema } from "../schema";
import type { CampaignFormValues } from "../schema";

/**
 * Create / edit campaign dialog — TASK-9.4.
 *
 * Two things this dialog must not get wrong:
 * 1. While `campaigns.get` is loading or failed it shows a skeleton or an error
 *    with a retry, **never** an empty form — an empty form looks exactly like
 *    "this campaign has no description", and saving it would wipe the real one.
 * 2. The UTM tag is read-only once the server attributed orders to the campaign
 *    (`utmLocked`), because attribution joined on the id recorded at order time;
 *    the server answers 409 if this guard is skipped, so it is not cosmetic.
 */

const STATUSES = CAMPAIGN_STATUS_FILTERS.filter(
  (value): value is CampaignStatus => value !== "all",
);

export type CampaignDialogMode = "create" | "edit";

export interface CampaignDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode: CampaignDialogMode;
  readonly t: (key: string) => string;
  /** Prefill; `null` for create. */
  readonly initial: CampaignFormValues | null;
  /** Only meaningful in edit mode. */
  readonly detailState: "loading" | "error" | "ready";
  /** Changes when the edit target changes, so the form remounts with new values. */
  readonly formKey: string;
  readonly detailError?: string | null;
  readonly onRetryDetail: () => void;
  readonly utmLocked: boolean;
  readonly submitting?: boolean;
  readonly submitError?: string | null;
  readonly onSubmit: (values: CampaignFormValues) => void;
}

const EMPTY: CampaignFormValues = {
  title: "",
  description: "",
  status: "draft",
  utmCampaign: "",
  budget: "",
  startsAt: "",
  endsAt: "",
};

const CampaignForm = ({
  t,
  initial,
  utmLocked,
  submitting,
  submitError,
  onCancel,
  onSubmit,
}: {
  readonly t: (key: string) => string;
  readonly initial: CampaignFormValues;
  readonly utmLocked: boolean;
  readonly submitting: boolean;
  readonly submitError: string | null;
  readonly onCancel: () => void;
  readonly onSubmit: (values: CampaignFormValues) => void;
}): ReactNode => {
  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: initial,
  });

  const errors = form.formState.errors;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        <Field data-invalid={Boolean(errors.title)}>
          <FieldLabel htmlFor="campaign-title">
            {t("campaigns.form.title")}
          </FieldLabel>
          <Input
            id="campaign-title"
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            placeholder={t("campaigns.form.title_placeholder")}
            {...form.register("title")}
          />
          {errors.title ? (
            <FieldError>{t("campaigns.form.required")}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={Boolean(errors.utmCampaign)}>
          <FieldLabel htmlFor="campaign-utm">
            {t("campaigns.form.utm")}
          </FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id="campaign-utm"
              className="font-mono"
              autoComplete="off"
              disabled={utmLocked}
              aria-invalid={Boolean(errors.utmCampaign)}
              placeholder={t("campaigns.form.utm_placeholder")}
              {...form.register("utmCampaign")}
            />
            {utmLocked ? (
              <LockIcon
                aria-hidden="true"
                className="size-4 shrink-0 text-fg-secondary"
              />
            ) : null}
          </div>
          <FieldDescription>
            {utmLocked
              ? t("campaigns.form.utm_locked")
              : t("campaigns.form.utm_helper")}
          </FieldDescription>
          {errors.utmCampaign ? (
            <FieldError>{t("campaigns.form.invalid")}</FieldError>
          ) : null}
        </Field>

        <div className="grid gap-4 md:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="campaign-status">
              {t("campaigns.form.status")}
            </FieldLabel>
            <Select
              value={form.watch("status")}
              onValueChange={(value) =>
                form.setValue("status", value as CampaignStatus, {
                  shouldValidate: true,
                })
              }
            >
              <SelectTrigger id="campaign-status" className="w-full">
                <SelectValue>
                  {(value: string) =>
                    t(statusLabelKey(value as CampaignStatus))
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_TONE[status]}`}
                    >
                      {t(statusLabelKey(status))}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field data-invalid={Boolean(errors.budget)}>
            <FieldLabel htmlFor="campaign-budget">
              {t("campaigns.form.budget")}
            </FieldLabel>
            <Input
              id="campaign-budget"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={Boolean(errors.budget)}
              placeholder="0"
              {...form.register("budget")}
            />
            {errors.budget ? (
              <FieldError>{t("campaigns.form.invalid_budget")}</FieldError>
            ) : null}
          </Field>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field data-invalid={Boolean(errors.startsAt)}>
            <FieldLabel htmlFor="campaign-starts">
              {t("campaigns.form.starts_at")}
            </FieldLabel>
            <Input
              id="campaign-starts"
              type="datetime-local"
              aria-invalid={Boolean(errors.startsAt)}
              {...form.register("startsAt")}
            />
            {errors.startsAt ? (
              <FieldError>{t("campaigns.form.required")}</FieldError>
            ) : null}
          </Field>

          <Field data-invalid={Boolean(errors.endsAt)}>
            <FieldLabel htmlFor="campaign-ends">
              {t("campaigns.form.ends_at")}
            </FieldLabel>
            <Input
              id="campaign-ends"
              type="datetime-local"
              aria-invalid={Boolean(errors.endsAt)}
              {...form.register("endsAt")}
            />
            <FieldDescription>
              {t("campaigns.form.ends_helper")}
            </FieldDescription>
            {errors.endsAt ? (
              <FieldError>{t("campaigns.form.invalid_range")}</FieldError>
            ) : null}
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="campaign-description">
            {t("campaigns.form.description")}
          </FieldLabel>
          <Textarea
            id="campaign-description"
            rows={3}
            {...form.register("description")}
          />
        </Field>
      </FieldGroup>

      {submitError ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {submitError}
        </p>
      ) : null}

      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("campaigns.form.cancel")}
        </Button>
        <Button type="submit" disabled={submitting}>
          {t("campaigns.form.save")}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const CampaignDialog = ({
  open,
  onOpenChange,
  mode,
  t,
  initial,
  detailState,
  formKey,
  detailError,
  onRetryDetail,
  utmLocked,
  submitting = false,
  submitError = null,
  onSubmit,
}: CampaignDialogProps): ReactNode => {
  const waiting = mode === "edit" && detailState === "loading";
  const failed = mode === "edit" && detailState === "error";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="campaign-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create"
              ? t("campaigns.dialog.create_title")
              : t("campaigns.dialog.edit_title")}
          </DialogTitle>
          <DialogDescription>{t("campaigns.dialog.body")}</DialogDescription>
        </DialogHeader>

        {waiting ? (
          <div
            data-testid="campaign-dialog-loading"
            className="flex flex-col gap-2"
          >
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : null}

        {failed ? (
          <div
            data-testid="campaign-dialog-error"
            className="flex flex-col gap-2"
          >
            <p role="alert" className="text-sm text-danger">
              {detailError ?? t("campaigns.dialog.load_failed")}
            </p>
            <Button type="button" variant="outline" onClick={onRetryDetail}>
              {t("campaigns.dialog.retry")}
            </Button>
          </div>
        ) : null}

        {waiting || failed ? null : (
          <CampaignForm
            key={formKey}
            t={t}
            initial={initial ?? EMPTY}
            utmLocked={utmLocked}
            submitting={submitting}
            submitError={submitError}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
