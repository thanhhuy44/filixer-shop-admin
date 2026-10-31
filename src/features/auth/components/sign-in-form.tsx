import type { ReactNode } from "react";
import { useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";

import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mapSignInErrorKey } from "@/features/auth/model";
import type { Translate } from "@/i18n/context";
import { authClient } from "@/lib/auth-client";

/**
 * Staff sign-in. Email + password only: the BRD makes staff accounts
 * invite-only, so there is no sign-up or "forgot password" surface yet.
 *
 * Validation is `react-hook-form` + `zod` like the other forms in the repo; the
 * only local state is the server-side error, which cannot be derived from the
 * form itself.
 */

/**
 * `false` while the markup is still the server-rendered HTML (and during the
 * hydration pass), `true` once React owns the page.
 *
 * The submit control must not accept a click before that: an un-hydrated click
 * is a *native* submit, which bypasses `onSubmit` entirely. `method="post"` on
 * the form is the fallback for that race, this flag removes it.
 */
const subscribeToNothing = (): (() => void) => () => {};
const getClientSnapshot = (): boolean => true;
const getServerSnapshot = (): boolean => false;

const useHydrated = (): boolean =>
  useSyncExternalStore(
    subscribeToNothing,
    getClientSnapshot,
    getServerSnapshot,
  );

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
});

export type SignInValues = z.infer<typeof signInSchema>;

export interface SignInFormProps {
  readonly t: Translate;
}

export const SignInForm = ({ t }: SignInFormProps): ReactNode => {
  const hydrated = useHydrated();
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const navigate = useNavigate();
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const submit = form.handleSubmit(async (values) => {
    setErrorKey(null);

    try {
      const { error } = await authClient.signIn.email({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setErrorKey(mapSignInErrorKey(error));
        return;
      }

      await navigate({ to: "/admin" });
    } catch {
      // A thrown error here is transport-level (offline, aborted request), so
      // "check the connection" is the honest message rather than "wrong
      // password".
      setErrorKey("auth.error_unreachable");
    }
  });

  return (
    // `method="post"` is load-bearing, not dead markup: if a click still lands
    // before hydration (disabled button, stale tab, automation), the browser
    // submits natively, and a GET submit serialises the fields into the URL —
    // which puts the password in browser history and the access log (measured
    // on a slow first paint, 2026-10-31). POST keeps it out of the URL; the
    // disabled state above is what keeps the fallback from being the main path.
    <form method="post" onSubmit={submit} noValidate>
      <FieldGroup>
        <Field data-invalid={Boolean(form.formState.errors.email)}>
          <FieldLabel htmlFor="sign-in-email">{t("auth.email")}</FieldLabel>
          <Input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            autoFocus
            aria-invalid={Boolean(form.formState.errors.email)}
            data-testid="sign-in-email"
            {...form.register("email")}
          />
          {form.formState.errors.email ? (
            <FieldError>{t("auth.email_invalid")}</FieldError>
          ) : null}
        </Field>

        <Field data-invalid={Boolean(form.formState.errors.password)}>
          <FieldLabel htmlFor="sign-in-password">
            {t("auth.password")}
          </FieldLabel>
          <Input
            id="sign-in-password"
            type="password"
            autoComplete="current-password"
            aria-invalid={Boolean(form.formState.errors.password)}
            data-testid="sign-in-password"
            {...form.register("password")}
          />
          {form.formState.errors.password ? (
            <FieldError>{t("auth.password_invalid")}</FieldError>
          ) : null}
        </Field>

        {errorKey ? (
          <p
            role="alert"
            data-testid="sign-in-error"
            className="rounded-md border border-destructive bg-destructive-soft px-3 py-2 text-sm text-destructive"
          >
            {t(errorKey)}
          </p>
        ) : null}

        <Button
          type="submit"
          className="h-11 w-full"
          disabled={!hydrated || form.formState.isSubmitting}
          data-testid="sign-in-submit"
        >
          {form.formState.isSubmitting
            ? t("auth.submitting")
            : t("auth.submit")}
        </Button>
      </FieldGroup>
    </form>
  );
};
