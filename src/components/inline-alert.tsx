import type { ReactNode } from "react";

import { cn } from "cn";
import { XIcon } from "lucide-react";

/**
 * Inline feedback primitive — Debt 22.
 *
 * Before this existed, a failed action had two outcomes: a card that replaces
 * the whole screen (`BackendErrorCard`) or nothing at all. The second one is
 * the dangerous case: an upload that rejects, or a toggle the server refuses,
 * left the user looking at a control that silently snapped back.
 *
 * Deliberately **inline, not a toast**: a toast needs a portal, a timer, a
 * queue and a dismissal policy, and none of the three call sites that need
 * feedback today survive the user navigating away — they are all about an
 * action the user just took, on the screen they are still looking at. A toast
 * layer can be added on top of this without changing the call sites.
 *
 * `role="alert"` for errors (announced immediately), `role="status"` for
 * information (announced when convenient) — the distinction is not cosmetic.
 */

export type InlineAlertTone = "error" | "info";

export interface InlineAlertProps {
  readonly message: string;
  readonly tone?: InlineAlertTone;
  readonly onDismiss?: () => void;
  readonly dismissLabel?: string;
  readonly testId?: string;
}

const TONE_CLASS: Record<InlineAlertTone, string> = {
  error: "border-destructive/40 bg-destructive-soft text-destructive",
  info: "border-accent/40 bg-accent-soft text-accent",
};

export const InlineAlert = ({
  message,
  tone = "error",
  onDismiss,
  dismissLabel,
  testId,
}: InlineAlertProps): ReactNode => (
  <div
    role={tone === "error" ? "alert" : "status"}
    data-testid={testId}
    data-tone={tone}
    className={cn(
      "flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
      TONE_CLASS[tone],
    )}
  >
    <span className="flex-1">{message}</span>
    {onDismiss === undefined ? null : (
      <button
        type="button"
        aria-label={dismissLabel}
        data-testid={testId === undefined ? undefined : `${testId}-dismiss`}
        onClick={onDismiss}
        className="-m-1 shrink-0 rounded p-1 hover:bg-foreground/5"
      >
        <XIcon aria-hidden="true" className="size-3" />
      </button>
    )}
  </div>
);
