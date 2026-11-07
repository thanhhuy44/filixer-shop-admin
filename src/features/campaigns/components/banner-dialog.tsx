import type { ReactNode } from "react";
import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";

import { MediaUploader } from "@/components/media/media-uploader";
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
import { Switch } from "@/components/ui/switch";
import type { BannerPlacement, CampaignListItem } from "@/orpc/schema/campaign";

import { PLACEMENT_ORDER, placementLabelKey } from "../model";
import { bannerFormSchema } from "../schema";
import type { BannerFormValues } from "../schema";
import { BannerPreview } from "./banner-preview";

/**
 * Create / edit banner dialog — TASK-9.4. Two columns: the form on the left, the
 * live placement preview on the right, both fed from the same watched values so
 * the preview cannot drift from what will be saved.
 *
 * The campaign select carries a "standalone" option because
 * `campaign_banners.campaign_id` is nullable: a banner can run without a
 * campaign, and after a campaign is deleted its banners end up exactly there.
 */

const STANDALONE = "__standalone__";

export type BannerDialogMode = "create" | "edit";

export interface BannerDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly mode: BannerDialogMode;
  readonly t: (key: string) => string;
  readonly initial: BannerFormValues;
  readonly formKey: string;
  readonly campaigns: readonly CampaignListItem[];
  /** Injected upload for one asset; omitted means "not wired", the uploader says so. */
  readonly onUploadImage?: (file: File) => Promise<string>;
  readonly submitting?: boolean;
  readonly submitError?: string | null;
  readonly onSubmit: (values: BannerFormValues) => void;
}

const BannerForm = ({
  t,
  initial,
  campaigns,
  onUploadImage,
  submitting,
  submitError,
  onCancel,
  onSubmit,
}: {
  readonly t: (key: string) => string;
  readonly initial: BannerFormValues;
  readonly campaigns: readonly CampaignListItem[];
  readonly onUploadImage?: (file: File) => Promise<string>;
  readonly submitting: boolean;
  readonly submitError: string | null;
  readonly onCancel: () => void;
  readonly onSubmit: (values: BannerFormValues) => void;
}): ReactNode => {
  const form = useForm<BannerFormValues>({
    resolver: zodResolver(bannerFormSchema),
    defaultValues: initial,
  });

  const values = form.watch();
  const errors = form.formState.errors;

  const selected =
    values.campaignId === "" || values.campaignId === STANDALONE
      ? null
      : campaigns.find((campaign) => campaign.id === values.campaignId);

  return (
    <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="banner-placement">
                {t("campaigns.banner.placement")}
              </FieldLabel>
              <Select
                value={values.placement}
                onValueChange={(value) =>
                  form.setValue("placement", value as BannerPlacement, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger id="banner-placement" className="w-full">
                  <SelectValue>
                    {(value: string) => t(placementLabelKey(value))}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {PLACEMENT_ORDER.map((placement) => (
                    <SelectItem key={placement} value={placement}>
                      {t(placementLabelKey(placement))}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="banner-campaign">
                {t("campaigns.banner.campaign")}
              </FieldLabel>
              <Select
                value={
                  values.campaignId === "" ? STANDALONE : values.campaignId
                }
                onValueChange={(value) =>
                  form.setValue(
                    "campaignId",
                    value === null || value === STANDALONE ? "" : value,
                    { shouldValidate: true },
                  )
                }
              >
                <SelectTrigger id="banner-campaign" className="w-full">
                  <SelectValue>
                    {(value: string) =>
                      value === STANDALONE
                        ? t("campaigns.banner.standalone")
                        : (campaigns.find((campaign) => campaign.id === value)
                            ?.title ?? t("campaigns.banner.standalone"))
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={STANDALONE}>
                    {t("campaigns.banner.standalone")}
                  </SelectItem>
                  {campaigns.map((campaign) => (
                    <SelectItem key={campaign.id} value={campaign.id}>
                      {campaign.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field data-invalid={Boolean(errors.title)}>
            <FieldLabel htmlFor="banner-title">
              {t("campaigns.banner.title")}
            </FieldLabel>
            <Input
              id="banner-title"
              autoComplete="off"
              aria-invalid={Boolean(errors.title)}
              {...form.register("title")}
            />
            {errors.title ? (
              <FieldError>{t("campaigns.form.required")}</FieldError>
            ) : null}
          </Field>

          <Field data-invalid={Boolean(errors.targetUrl)}>
            <FieldLabel htmlFor="banner-target">
              {t("campaigns.banner.target")}
            </FieldLabel>
            <Input
              id="banner-target"
              className="font-mono"
              autoComplete="off"
              placeholder="/collections/summer"
              aria-invalid={Boolean(errors.targetUrl)}
              {...form.register("targetUrl")}
            />
            {errors.targetUrl ? (
              <FieldError>{t("campaigns.form.required")}</FieldError>
            ) : null}
          </Field>

          <Field data-invalid={Boolean(errors.desktopImageUrl)}>
            <FieldLabel htmlFor="banner-desktop">
              {t("campaigns.banner.desktop")}
            </FieldLabel>
            {onUploadImage ? (
              <MediaUploader
                items={
                  values.desktopImageUrl === ""
                    ? []
                    : [
                        {
                          id: "banner-desktop",
                          url: values.desktopImageUrl,
                          primary: false,
                        },
                      ]
                }
                t={t}
                onFiles={() => {}}
                onRemove={() =>
                  form.setValue("desktopImageUrl", "", { shouldValidate: true })
                }
                onUpload={async (file) => {
                  const url = await onUploadImage(file);
                  form.setValue("desktopImageUrl", url, {
                    shouldValidate: true,
                  });
                  return url;
                }}
              />
            ) : null}
            <Input
              id="banner-desktop"
              className="font-mono"
              autoComplete="off"
              placeholder="https://cdn.example.com/hero.webp"
              aria-invalid={Boolean(errors.desktopImageUrl)}
              {...form.register("desktopImageUrl")}
            />
            <FieldDescription>
              {t("campaigns.banner.assets_hint")}
            </FieldDescription>
            {errors.desktopImageUrl ? (
              <FieldError>{t("campaigns.banner.url_invalid")}</FieldError>
            ) : null}
          </Field>

          <Field data-invalid={Boolean(errors.mobileImageUrl)}>
            <FieldLabel htmlFor="banner-mobile">
              {t("campaigns.banner.mobile")}
            </FieldLabel>
            {onUploadImage ? (
              <MediaUploader
                items={
                  values.mobileImageUrl === ""
                    ? []
                    : [
                        {
                          id: "banner-mobile",
                          url: values.mobileImageUrl,
                          primary: false,
                        },
                      ]
                }
                t={t}
                onFiles={() => {}}
                onRemove={() =>
                  form.setValue("mobileImageUrl", "", { shouldValidate: true })
                }
                onUpload={async (file) => {
                  const url = await onUploadImage(file);
                  form.setValue("mobileImageUrl", url, {
                    shouldValidate: true,
                  });
                  return url;
                }}
              />
            ) : null}
            <Input
              id="banner-mobile"
              className="font-mono"
              autoComplete="off"
              placeholder={t("campaigns.banner.optional")}
              aria-invalid={Boolean(errors.mobileImageUrl)}
              {...form.register("mobileImageUrl")}
            />
            {errors.mobileImageUrl ? (
              <FieldError>{t("campaigns.banner.url_invalid")}</FieldError>
            ) : null}
          </Field>

          <div className="flex items-center justify-between rounded border border-border p-2">
            <span className="text-sm text-foreground">
              {t("campaigns.banner.active")}
            </span>
            <Switch
              aria-label={t("campaigns.banner.active")}
              checked={values.isActive}
              onCheckedChange={(checked) =>
                form.setValue("isActive", checked, { shouldValidate: true })
              }
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field data-invalid={Boolean(errors.startsAt)}>
              <FieldLabel htmlFor="banner-starts">
                {t("campaigns.form.starts_at")}
              </FieldLabel>
              <Input
                id="banner-starts"
                type="datetime-local"
                {...form.register("startsAt")}
              />
            </Field>

            <Field data-invalid={Boolean(errors.endsAt)}>
              <FieldLabel htmlFor="banner-ends">
                {t("campaigns.form.ends_at")}
              </FieldLabel>
              <Input
                id="banner-ends"
                type="datetime-local"
                aria-invalid={Boolean(errors.endsAt)}
                {...form.register("endsAt")}
              />
              {errors.endsAt ? (
                <FieldError>{t("campaigns.form.invalid_range")}</FieldError>
              ) : null}
            </Field>
          </div>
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
            {t("campaigns.banner.save")}
          </Button>
        </DialogFooter>
      </form>

      <BannerPreview
        t={t}
        placement={values.placement}
        title={values.title}
        targetUrl={values.targetUrl}
        utmCampaign={selected?.utmCampaign ?? null}
        desktopImageUrl={values.desktopImageUrl}
        mobileImageUrl={values.mobileImageUrl}
      />
    </div>
  );
};

export const BannerDialog = ({
  open,
  onOpenChange,
  mode,
  t,
  initial,
  formKey,
  campaigns,
  onUploadImage,
  submitting = false,
  submitError = null,
  onSubmit,
}: BannerDialogProps): ReactNode => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent data-testid="banner-dialog" className="max-w-4xl">
      <DialogHeader>
        <DialogTitle>
          {mode === "create"
            ? t("campaigns.banner.create_title")
            : t("campaigns.banner.edit_title")}
        </DialogTitle>
        <DialogDescription>{t("campaigns.banner.body")}</DialogDescription>
      </DialogHeader>

      <BannerForm
        key={formKey}
        t={t}
        initial={initial}
        campaigns={campaigns}
        onUploadImage={onUploadImage}
        submitting={submitting}
        submitError={submitError}
        onCancel={() => onOpenChange(false)}
        onSubmit={onSubmit}
      />
    </DialogContent>
  </Dialog>
);
