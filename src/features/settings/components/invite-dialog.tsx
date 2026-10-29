import type { ReactNode } from "react";
import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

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
import type { StaffRole } from "@/features/shell/nav";

import {
  ASSIGNABLE_ROLES,
  ROLE_CAPABILITY_KEY,
  ROLE_LABEL_KEY,
} from "../model";

/**
 * Invite dialog — spec §3.2: email + role select whose options carry an inline
 * capability line, so the inviter sees what the role can do before sending.
 * Validation is `react-hook-form` + `zod`, per the task contract.
 */

const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["manager", "fulfillment", "marketing"]),
});

export type InviteValues = z.infer<typeof inviteSchema>;

export interface InviteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly t: (key: string) => string;
  readonly onInvite: (values: InviteValues) => void;
}

const DEFAULT_ROLE: StaffRole = "fulfillment";

export const InviteDialog = ({
  open,
  onOpenChange,
  t,
  onInvite,
}: InviteDialogProps): ReactNode => {
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", role: DEFAULT_ROLE as InviteValues["role"] },
  });

  const submit = form.handleSubmit((values) => {
    onInvite(values);
    form.reset();
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings.invite_title")}</DialogTitle>
          <DialogDescription>{t("settings.invite_body")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate>
          <FieldGroup>
            <Field data-invalid={Boolean(form.formState.errors.email)}>
              <FieldLabel htmlFor="invite-email">
                {t("settings.invite_email")}
              </FieldLabel>
              <Input
                id="invite-email"
                type="email"
                autoComplete="off"
                aria-invalid={Boolean(form.formState.errors.email)}
                {...form.register("email")}
              />
              {form.formState.errors.email ? (
                <FieldError>{t("settings.invite_email_invalid")}</FieldError>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="invite-role">
                {t("settings.invite_role")}
              </FieldLabel>
              <Select
                value={form.watch("role")}
                onValueChange={(value) =>
                  form.setValue("role", value as InviteValues["role"], {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger id="invite-role" className="w-full">
                  <SelectValue>
                    {(value: string) => t(ROLE_LABEL_KEY[value as StaffRole])}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {ASSIGNABLE_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      <span className="flex flex-col">
                        <span>{t(ROLE_LABEL_KEY[role])}</span>
                        <span className="text-xs text-fg-secondary">
                          {t(ROLE_CAPABILITY_KEY[role])}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                {t(ROLE_CAPABILITY_KEY[form.watch("role")])}
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              {t("settings.cancel")}
            </Button>
            <Button type="submit">{t("settings.invite_submit")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
