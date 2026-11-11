import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent, FocusEvent, ReactNode } from "react";

import { cn } from "cn";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ImageOffIcon,
  ImagePlusIcon,
  StarIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { FieldError, FieldLabel } from "@/components/ui/field";
import { useMediaUpload } from "@/hooks/use-media-upload";
import { useLocale } from "@/i18n/context";

import { mediaDisplayName } from "./image-library-grid";
import { ImageSelectDialog } from "./image-select-dialog";
import type { ImageSelectMultipleProps } from "./image-select-types";

/**
 * Multi-image field — Designer `multi-addendum.md` (M5).
 *
 * The URL array *is* the order: index 0 is the primary image and `position` in
 * `product_media`; there is no separate `primary` flag to drift from it. Making
 * an image primary is a move-to-front, and undoing a removal puts the image
 * back at the exact index it left — both are reorders, never swaps.
 *
 * Clicking a tile does nothing (unlike the single field): the only ways to
 * change the list are the four per-tile buttons, drag, and the add tile.
 */

const MAX_IMAGES = 20;
const UNDO_TIMEOUT_MS = 7000;

interface RemovedImage {
  readonly url: string;
  readonly index: number;
}

export const MultiImageField = ({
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
  testId,
}: ImageSelectMultipleProps): ReactNode => {
  const { t } = useLocale();
  const generatedId = useId();
  const [open, setOpen] = useState(false);
  const [removed, setRemoved] = useState<RemovedImage | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [failedUrls, setFailedUrls] = useState<readonly string[]>([]);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { upload, storageConfigured, missingStorageKeys } = useMediaUpload(
    scope,
    { entityId },
  );

  const locked = readOnly || disabled;
  const atMax = value.length >= MAX_IMAGES;
  const addId = id ?? `${testId ?? "image-multi-select"}-${generatedId}`;
  const errorId = `${addId}-error`;
  const storageMissing = storageConfigured === false;

  const clearUndoTimer = (): void => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  };

  useEffect(
    () => () => {
      clearUndoTimer();
    },
    [],
  );

  const move = (from: number, to: number): void => {
    if (from === to || from < 0 || to < 0) return;
    if (from >= value.length || to >= value.length) return;

    const next = [...value];
    const [moved] = next.splice(from, 1);

    next.splice(to, 0, moved);
    onChange(next);
  };

  const removeAt = (index: number): void => {
    const url = value[index];

    onChange(value.filter((_, itemIndex) => itemIndex !== index));
    clearUndoTimer();
    setRemoved({ url, index });
    undoTimerRef.current = setTimeout(() => {
      setRemoved(null);
      undoTimerRef.current = null;
    }, UNDO_TIMEOUT_MS);
  };

  const undoRemove = (): void => {
    if (removed === null) return;

    const next = [...value];
    next.splice(Math.min(removed.index, next.length), 0, removed.url);
    clearUndoTimer();
    setRemoved(null);
    onChange(next);
  };

  const handleBlur = (event: FocusEvent<HTMLElement>): void => {
    const next = event.relatedTarget;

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

  const openPicker = (): void => {
    if (locked || atMax) return;

    clearUndoTimer();
    setRemoved(null);
    setOpen(true);
  };

  const handleDrop = (event: DragEvent<HTMLLIElement>, index: number): void => {
    event.preventDefault();

    if (dragIndex !== null) move(dragIndex, index);

    setDragIndex(null);
  };

  const accessibleName = ariaLabel ?? label ?? t("media.multi.add");
  const reason =
    disabledReason ??
    (storageMissing ? t("media.upload_unavailable") : undefined);

  return (
    <section
      className="flex w-full flex-col gap-2"
      data-testid={testId ?? "image-multi-select"}
      data-disabled={disabled || undefined}
      data-readonly={readOnly || undefined}
      onBlur={handleBlur}
    >
      {label !== undefined ? (
        <FieldLabel htmlFor={addId}>{label}</FieldLabel>
      ) : null}

      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {value.map((url, index) => {
          const broken = failedUrls.includes(url);
          const isPrimary = index === 0;

          return (
            <li
              key={`${url}-${index}`}
              className="group relative"
              draggable={!locked}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => handleDrop(event, index)}
              onDragEnd={() => setDragIndex(null)}
              data-testid={`image-multi-tile-${index}`}
            >
              <div
                className={cn(
                  "relative aspect-square overflow-hidden rounded-lg border border-border bg-muted",
                  dragIndex === index && "opacity-60",
                )}
              >
                {broken ? (
                  <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-warning">
                    <ImageOffIcon aria-hidden="true" />
                    <span className="text-2xs break-all">
                      {t("media.library.broken")}
                    </span>
                  </span>
                ) : (
                  <img
                    src={url}
                    alt={mediaDisplayName(
                      url.split("?")[0]?.split("/").pop() ?? "",
                    )}
                    loading="lazy"
                    className="size-full object-cover"
                    onError={() =>
                      setFailedUrls((current) =>
                        current.includes(url) ? current : [...current, url],
                      )
                    }
                  />
                )}

                {isPrimary ? (
                  <span
                    className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-full bg-accent px-1.5 py-0.5 text-2xs text-accent-foreground"
                    data-testid="image-multi-primary"
                  >
                    <StarIcon aria-hidden="true" className="size-3" />
                    {t("media.multi.primary")}
                  </span>
                ) : null}

                {!locked ? (
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/50 to-transparent p-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100">
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      aria-label={t("media.multi.make_primary")}
                      title={t("media.multi.make_primary")}
                      data-testid={`image-multi-primary-${index}`}
                      disabled={isPrimary}
                      onClick={() => move(index, 0)}
                    >
                      <StarIcon aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      aria-label={`${t("media.multi.move_left")} ${index + 1}`}
                      title={t("media.multi.move_left")}
                      data-testid={`image-multi-move-left-${index}`}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowLeftIcon aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      aria-label={`${t("media.multi.move_right")} ${index + 1}`}
                      title={t("media.multi.move_right")}
                      data-testid={`image-multi-move-right-${index}`}
                      disabled={index === value.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowRightIcon aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      className="text-destructive"
                      aria-label={`${t("media.multi.remove")} ${index + 1}`}
                      title={t("media.multi.remove")}
                      data-testid={`image-multi-remove-${index}`}
                      onClick={() => removeAt(index)}
                    >
                      <XIcon aria-hidden="true" />
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}

        {locked && value.length === 0 ? (
          <li
            className="col-span-3 flex aspect-square w-full items-center justify-center rounded-lg border border-dashed border-border bg-surface p-2 text-center text-xs text-fg-secondary sm:col-span-4"
            data-testid="image-multi-empty"
          >
            {t("media.multi.empty")}
          </li>
        ) : null}

        {!locked ? (
          <li>
            <button
              id={addId}
              type="button"
              onClick={openPicker}
              disabled={atMax}
              aria-label={accessibleName}
              aria-invalid={error !== undefined || undefined}
              aria-describedby={error !== undefined ? errorId : undefined}
              data-testid="image-multi-add"
              className={cn(
                "flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border-strong bg-surface p-2 text-center transition-colors outline-none",
                "hover:border-accent hover:bg-accent-soft/40 focus-visible:ring-3 focus-visible:ring-ring/50",
                "disabled:cursor-not-allowed disabled:opacity-60",
              )}
            >
              <ImagePlusIcon
                aria-hidden="true"
                size={20}
                className="text-muted-foreground"
              />
              <span className="text-xs font-medium">
                {t("media.multi.add")}
              </span>
            </button>
          </li>
        ) : null}
      </ul>

      {value.length > 0 ? (
        <p
          className="text-2xs text-fg-secondary"
          data-testid="image-multi-hint"
        >
          {value.length}/{MAX_IMAGES} {t("media.library.count_suffix")} ·{" "}
          {t("media.multi.hint")}
        </p>
      ) : null}

      {atMax ? (
        <p
          className="text-2xs text-fg-secondary"
          data-testid="image-multi-limit"
        >
          {t("media.multi.limit_reached")}
        </p>
      ) : null}

      {removed !== null ? (
        <div
          role="status"
          data-testid="image-multi-undo"
          className="flex items-center justify-between gap-2 rounded-md border border-border bg-surface-raised px-3 py-2 text-xs"
        >
          <span>{t("media.multi.undo")}</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            data-testid="image-multi-undo-button"
            onClick={undoRemove}
          >
            {t("media.select.undo")}
          </Button>
        </div>
      ) : null}

      {error !== undefined ? (
        <FieldError id={errorId} data-testid="image-multi-error">
          {error}
        </FieldError>
      ) : null}

      {reason !== undefined && (disabled || storageMissing) ? (
        <p
          className="text-2xs text-fg-secondary"
          data-testid="image-multi-disabled-reason"
        >
          {reason}
          {storageMissing && missingStorageKeys.length > 0
            ? ` (${missingStorageKeys.join(", ")})`
            : null}
        </p>
      ) : null}

      {name !== undefined ? (
        <input type="hidden" name={name} value={value.join(",")} readOnly />
      ) : null}

      <ImageSelectDialog
        key={`${scope}-${open ? "open" : "closed"}`}
        open={open}
        onOpenChange={setOpen}
        multiple
        scope={scope}
        entityId={entityId}
        value={value}
        max={MAX_IMAGES}
        upload={upload}
        storageConfigured={storageConfigured}
        missingStorageKeys={missingStorageKeys}
        onSelect={onChange}
        onObjectDeleted={(url) => {
          if (value.includes(url)) {
            onChange(value.filter((item) => item !== url));
          }
        }}
      />
    </section>
  );
};
