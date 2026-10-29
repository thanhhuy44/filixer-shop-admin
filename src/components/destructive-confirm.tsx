import { useState } from "react";
import type { ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Two-step confirmation for destructive staff actions (spec §2.3): the first
 * step states the consequence and asks to continue, the second one is the only
 * place where the destructive button exists. Closing resets to step 1 so a
 * reopened dialog always starts from the safe state.
 */

export interface DestructiveConfirmProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly body: string;
  readonly confirmLabel: string;
  readonly t: (key: string) => string;
  readonly onConfirm: () => void;
}

export const DestructiveConfirm = ({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  t,
  onConfirm,
}: DestructiveConfirmProps): ReactNode => {
  const [step, setStep] = useState<1 | 2>(1);

  const changeOpen = (next: boolean): void => {
    if (!next) setStep(1);
    onOpenChange(next);
  };

  const confirm = (): void => {
    onConfirm();
    changeOpen(false);
  };

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogContent data-testid="destructive-confirm" data-step={step}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {step === 1 ? body : t("settings.confirm_second_step")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("settings.cancel")}</AlertDialogCancel>
          {step === 1 ? (
            <AlertDialogAction onClick={() => setStep(2)}>
              {t("settings.confirm_continue")}
            </AlertDialogAction>
          ) : (
            <AlertDialogAction
              onClick={confirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {confirmLabel}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
