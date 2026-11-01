import type { ReactNode } from "react";
import { useState } from "react";

import { ArchiveIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { OrderDetail } from "@/orpc/schema/order";

/**
 * Archive order — Screen 5 §4.5. The smallest of the three dialogs and still two
 * steps, because archiving hides the order from the working list.
 *
 * Offered only for `open` + `fulfilled` + settled money, which is exactly the
 * procedure's own guard; nothing moves in stock or in the ledger, so the impact
 * summary says that in as many words instead of pretending to be a money dialog.
 */

type Step = "draft" | "confirm";

export interface ArchiveDialogProps {
  readonly order: OrderDetail;
  readonly open: boolean;
  readonly t: (key: string) => string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export const ArchiveDialog = ({
  order,
  open,
  t,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: ArchiveDialogProps): ReactNode => {
  const [step, setStep] = useState<Step>("draft");

  const close = (): void => {
    setStep("draft");
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !saving) close();
      }}
    >
      <DialogContent data-testid="archive-dialog" className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {step === "draft"
              ? `${t("orders.archive.title")} ${order.orderNumber}`
              : t("orders.archive.confirm_title")}
          </DialogTitle>
          <DialogDescription>
            {step === "draft"
              ? t("orders.archive.subtitle")
              : t("orders.archive.confirm_subtitle")}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2 rounded-md border border-border/60 bg-muted/40 p-3 text-sm">
          <div className="flex items-center gap-2">
            <ArchiveIcon aria-hidden="true" size={14} />
            <span className="text-fg-secondary">
              {t("orders.archive.next_status")}
            </span>
            <span
              data-testid="archive-summary-status"
              className="ml-auto text-foreground"
            >
              {t("orders.status.archived")}
            </span>
          </div>
          <p className="text-xs text-fg-secondary">
            {t("orders.archive.no_side_effects")}
          </p>
          {error ? (
            <p
              role="alert"
              data-testid="archive-server-error"
              className="text-xs text-destructive"
            >
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          {step === "draft" ? (
            <>
              <Button
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={close}
              >
                {t("orders.archive.dismiss")}
              </Button>
              <Button
                data-testid="archive-next"
                className="h-11"
                disabled={saving}
                onClick={() => setStep("confirm")}
              >
                {t("orders.archive.next")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                className="h-11"
                disabled={saving}
                onClick={() => setStep("draft")}
              >
                {t("orders.archive.back")}
              </Button>
              <Button
                data-testid="archive-confirm"
                variant="destructive"
                className="h-11"
                disabled={saving}
                onClick={onConfirm}
              >
                {t("orders.archive.confirm")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
