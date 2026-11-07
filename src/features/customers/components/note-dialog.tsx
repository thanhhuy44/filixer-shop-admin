import type { ReactNode } from "react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { CUSTOMER_NOTE_MAX_LENGTH } from "../new-model";

/**
 * Note dialog for the directory row menu (spec §4.13 col 8, "Ghi chú nội bộ").
 *
 * Same contract as the address dialog: the route owns `open` and closes it only
 * after the write resolves, so a refused save stays visible with its message
 * instead of looking like a success. The 2000-character cap matches
 * `AddCustomerNoteInputSchema` and the composer on the detail screen.
 */

export interface NoteDialogProps {
  readonly open: boolean;
  readonly customerName: string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly t: (key: string) => string;
  readonly onClose: () => void;
  readonly onSave: (body: string) => void;
}

export const NoteDialog = ({
  open,
  customerName,
  saving = false,
  error = null,
  t,
  onClose,
  onSave,
}: NoteDialogProps): ReactNode => {
  const [body, setBody] = useState("");

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-testid="note-dialog" className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("customers.note_dialog_title")}</DialogTitle>
          <DialogDescription>
            {customerName === ""
              ? t("customers.note_dialog_description")
              : `${customerName} — ${t("customers.note_dialog_description")}`}
          </DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel htmlFor="note-dialog-body">
            {t("customers.section_notes")}
          </FieldLabel>
          <Textarea
            id="note-dialog-body"
            data-testid="note-dialog-body"
            rows={5}
            maxLength={CUSTOMER_NOTE_MAX_LENGTH}
            value={body}
            placeholder={t("customers.note_placeholder")}
            onChange={(event) => setBody(event.target.value)}
          />
          <span className="self-end font-mono text-xs text-fg-secondary">
            {body.length} / {CUSTOMER_NOTE_MAX_LENGTH}
          </span>
          {error ? (
            <FieldError data-testid="note-dialog-error">{error}</FieldError>
          ) : null}
        </Field>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("customers.cancel")}
          </Button>
          <Button
            data-testid="note-dialog-save"
            disabled={body.trim() === "" || saving}
            onClick={() => onSave(body.trim())}
          >
            {t("customers.note_save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
