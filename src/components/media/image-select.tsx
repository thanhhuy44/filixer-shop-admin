import { useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, ReactNode } from "react";

import { cn } from "cn";
import { ImageOffIcon, ImagePlusIcon, PencilIcon, XIcon } from "lucide-react";

import { ImageSelectDialog } from "./image-select-dialog";

import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaUpload } from "@/hooks/use-media-upload";
import type { PresignScope } from "@/hooks/use-media-upload";
import { useLocale } from "@/i18n/context";

/**
 * `ImageSelect` — the form field half of the shared image picker (M2).
 *
 * Behaves like any other Input: it is 100% controlled (`value` / `onChange`),
 * never reads `useFormContext`, never saves on its own, and emits exactly one
 * `onChange` per completed action. The picker itself is `ImageSelectDialog`;
 * the upload seam and the "is storage configured?" answer come from
 * `useMediaUpload`, so this component cannot drift from the rest of the app.
 *
 * Remove ≠ delete (decision (c) in `pm/plan.md`): the remove action only clears
 * the value. The object on the bucket is untouched — the only place that
 * deletes is the library dialog, behind a confirm.
 */

export type ImageSelectValue = string | null;

export interface ImageSelectProps {
  readonly value: ImageSelectValue;
  readonly onChange: (value: ImageSelectValue) => void;
  readonly onBlur?: () => void;
  readonly name?: string;
  readonly id?: string;
  /** Folder + RBAC scope of the library this field reads from. */
  readonly scope: PresignScope;
  /** Entity uuid when editing; omitted when creating. */
  readonly entityId?: string;
  /** Rendered label, skipped when the call site already has one. */
  readonly label?: string;
  /** Accessible name for call sites that label the field externally. */
  readonly ariaLabel?: string;
  /** Already-translated error message rendered under the field. */
  readonly error?: string;
  /** View-only: image readable, no actions, trigger does not open. */
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  /** Why the control is disabled — shown as text under it (E-1). */
  readonly disabledReason?: string;
  /** Preview ratio, defaults to 16 / 10 per the UI spec. */
  readonly aspectRatio?: number;
  readonly testId?: string;
}

/** Designer §2: the undo strip lives 7s and is pure local state. */
const UNDO_TIMEOUT_MS = 7000;
const DEFAULT_ASPECT_RATIO = 16 / 10;

export const ImageSelect = ({
  value,
  onChange,
  onBlur,
  name,
  id,
  scope,
  entityId,
  label,
  ariaLabel,
  error,
  readOnly = false,
  disabled = false,
  disabledReason,
  aspectRatio = DEFAULT_ASPECT_RATIO,
  testId,
}: ImageSelectProps): ReactNode => {
  const { t } = useLocale();
  const generatedId = useId();
  const [open, setOpen] = useState(false);
  const [undoValue, setUndoValue] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const undoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { upload, storageConfigured, missingStorageKeys } = useMediaUpload(
    scope,
    { entityId },
  );

  const triggerId = id ?? `${testId ?? "image-select"}-${generatedId}`;
  const errorId = `${triggerId}-error`;
  const storageMissing = storageConfigured === false;
  const statusLoading = storageConfigured === undefined;
  // Fail closed while the status is unknown, and never open a picker that
  // cannot list anything. `readOnly` keeps the image readable but inert.
  const cannotOpen = disabled || readOnly || statusLoading;
  const missing = value !== null && failedUrl === value;
  const showUndo = undoValue !== null && value === null;

  const clearUndoTimer = (): void => {
    if (undoTimeoutRef.current !== null) {
      clearTimeout(undoTimeoutRef.current);
      undoTimeoutRef.current = null;
    }
  };

  // The strip is the only timer in this component; unmount is the one exit no
  // handler of ours runs, so the timeout is cleared there.
  useEffect(
    () => () => {
      clearUndoTimer();
    },
    [],
  );

  const openPicker = (): void => {
    if (cannotOpen) return;

    clearUndoTimer();
    setUndoValue(null);
    setOpen(true);
  };

  const handleRemove = (): void => {
    if (value === null) return;

    const previous = value;

    onChange(null);
    setUndoValue(previous);
    clearUndoTimer();
    undoTimeoutRef.current = setTimeout(() => {
      setUndoValue(null);
      undoTimeoutRef.current = null;
    }, UNDO_TIMEOUT_MS);
  };

  const handleUndo = (): void => {
    if (undoValue === null) return;

    clearUndoTimer();
    setUndoValue(null);
    onChange(undoValue);
  };

  const handleSelect = (next: ImageSelectValue): void => {
    onChange(next);
  };

  const handleBlur = (event: FocusEvent<HTMLElement>): void => {
    const next = event.relatedTarget;

    // Focus moving inside the field (or into the portalled picker) is not a
    // blur of the field: RHF should mark "touched" once, on the way out.
    if (next instanceof Node) {
      if (event.currentTarget.contains(next)) return;
      if (
        next instanceof Element &&
        next.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        return;
      }
    }

    onBlur?.();
  };

  const accessibleName =
    ariaLabel ??
    (label !== undefined
      ? t("media.select.trigger_label").replace("{label}", label)
      : t("media.select.change"));

  const reason =
    disabledReason ??
    (storageMissing ? t("media.upload_unavailable") : undefined);

  return (
    <section
      className="flex w-full max-w-[360px] flex-col gap-2"
      data-testid={testId ?? "image-select"}
      data-disabled={disabled || undefined}
      data-readonly={readOnly || undefined}
      onBlur={handleBlur}
    >
      {label !== undefined ? (
        <FieldLabel htmlFor={triggerId}>{label}</FieldLabel>
      ) : null}

      <button
        id={triggerId}
        type="button"
        onClick={openPicker}
        aria-label={accessibleName}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        aria-disabled={readOnly || undefined}
        disabled={disabled || statusLoading || storageMissing}
        data-testid="image-select-trigger"
        className={cn(
          "group relative w-full overflow-hidden rounded-lg border text-left transition-colors outline-none",
          "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring",
          disabled && "cursor-not-allowed opacity-60",
          readOnly && "cursor-default",
          error !== undefined
            ? "border-destructive"
            : missing
              ? "border-warning bg-warning-soft"
              : value === null
                ? "border-dashed border-border-strong bg-surface hover:border-accent hover:bg-accent-soft/40"
                : "border-border bg-muted hover:border-accent",
        )}
        style={{ aspectRatio: String(aspectRatio) }}
      >
        {statusLoading ? (
          <Skeleton className="size-full" />
        ) : missing ? (
          <span
            className="flex size-full flex-col items-center justify-center gap-1 p-4 text-center"
            data-testid="image-select-missing"
          >
            <ImageOffIcon aria-hidden="true" className="text-warning" />
            <span className="text-xs text-warning">
              {t("media.select.missing")}
            </span>
          </span>
        ) : value === null ? (
          <span className="flex size-full flex-col items-center justify-center gap-1 p-4 text-center">
            <ImagePlusIcon
              aria-hidden="true"
              size={20}
              className="text-muted-foreground transition-colors group-hover:text-accent"
            />
            <span className="text-sm font-medium">{t("media.select.add")}</span>
            <span className="text-2xs text-muted-foreground">
              {t("media.select.empty_hint")}
            </span>
          </span>
        ) : (
          <>
            <img
              key={value}
              src={value}
              alt=""
              loading="lazy"
              className="size-full object-cover"
              onError={() => setFailedUrl(value)}
            />
            {!readOnly && !disabled ? (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 transition-opacity group-hover:opacity-100">
                <PencilIcon
                  aria-hidden="true"
                  size={20}
                  className="text-white"
                />
              </span>
            ) : null}
          </>
        )}
      </button>

      {value !== null && !readOnly && !disabled ? (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            data-testid="image-select-change"
            onClick={openPicker}
            disabled={statusLoading}
          >
            {t("media.select.change")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive-soft"
            data-testid="image-select-remove"
            onClick={handleRemove}
          >
            <XIcon aria-hidden="true" />
            {t("media.select.remove")}
          </Button>
        </div>
      ) : null}

      {showUndo ? (
        <div
          role="status"
          data-testid="image-select-undo"
          className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-raised px-3 py-2 text-xs"
        >
          <span>{t("media.select.removed")}</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            data-testid="image-select-undo-button"
            onClick={handleUndo}
          >
            {t("media.select.undo")}
          </Button>
        </div>
      ) : null}

      {error !== undefined ? (
        <FieldError id={errorId} data-testid="image-select-error">
          {error}
        </FieldError>
      ) : null}

      {reason !== undefined && (disabled || storageMissing) ? (
        <p
          className="text-2xs text-fg-secondary"
          data-testid="image-select-disabled-reason"
        >
          {reason}
          {storageMissing && missingStorageKeys.length > 0
            ? ` (${missingStorageKeys.join(", ")})`
            : null}
        </p>
      ) : null}

      {name !== undefined ? (
        <input type="hidden" name={name} value={value ?? ""} readOnly />
      ) : null}

      <ImageSelectDialog
        key={`${scope}-${open ? "open" : "closed"}`}
        open={open}
        onOpenChange={setOpen}
        scope={scope}
        entityId={entityId}
        value={value}
        onSelect={handleSelect}
        upload={upload}
        storageConfigured={storageConfigured}
        missingStorageKeys={missingStorageKeys}
      />
    </section>
  );
};
