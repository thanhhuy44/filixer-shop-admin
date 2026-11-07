import type { ReactNode } from "react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CustomerNoteItem } from "@/orpc/schema/customer";

/**
 * Notes timeline — Screen 14 §4.14. The composer calls `customers.addNote`
 * (max 2000 chars, matching the input schema), and the timeline below renders
 * what the detail query already returned: no extra fetch per note.
 *
 * Notes are append-only, so there is no edit or delete affordance here. The
 * author name comes from the server (`staffName`), never from the session — a
 * note written by a colleague must show *their* name.
 */

export interface NoteTimelineProps {
  readonly notes: readonly CustomerNoteItem[];
  readonly locale: string;
  readonly saving?: boolean;
  readonly error?: string | null;
  readonly t: (key: string) => string;
  readonly onSubmit: (body: string) => void;
}

const NOTE_MAX_LENGTH = 2000;

const formatStamp = (iso: string, locale: string): string =>
  new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));

export const NoteTimeline = ({
  notes,
  locale,
  saving = false,
  error = null,
  t,
  onSubmit,
}: NoteTimelineProps): ReactNode => {
  const [draft, setDraft] = useState("");
  const trimmed = draft.trim();

  return (
    <div data-testid="note-timeline" className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Textarea
          data-testid="note-input"
          value={draft}
          maxLength={NOTE_MAX_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={t("customers.note_placeholder")}
          aria-label={t("customers.note_placeholder")}
        />
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs text-fg-secondary">
            {trimmed.length}/{NOTE_MAX_LENGTH}
          </span>
          <Button
            data-testid="note-save"
            size="sm"
            disabled={trimmed === "" || saving}
            onClick={() => {
              onSubmit(trimmed);
              setDraft("");
            }}
          >
            {t("customers.note_save")}
          </Button>
        </div>
        {error ? (
          <p
            role="alert"
            data-testid="note-error"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>

      {notes.length === 0 ? (
        <p data-testid="note-empty" className="text-xs text-fg-secondary">
          {t("customers.note_empty")}
        </p>
      ) : (
        <ol className="flex flex-col gap-3">
          {notes.map((note) => (
            <li
              key={note.id}
              data-testid="note-item"
              className="relative border-l border-border pl-4"
            >
              <span
                aria-hidden="true"
                className="absolute -left-[3px] top-1.5 size-1.5 rounded-full bg-accent"
              />
              <div className="flex items-center gap-2 text-xs text-fg-secondary">
                <span className="font-medium text-foreground">
                  {note.staffName ?? t("customers.note_unknown_staff")}
                </span>
                <span className="font-mono">
                  {formatStamp(note.createdAt, locale)}
                </span>
              </div>
              <p className="whitespace-pre-line text-sm text-foreground">
                {note.body}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
