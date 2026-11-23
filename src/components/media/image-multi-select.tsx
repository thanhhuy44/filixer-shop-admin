import { useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, ReactNode } from "react";

import { move } from "@dnd-kit/helpers";
import { DragDropProvider, DragOverlay } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { cn } from "cn";
import {
  GripVerticalIcon,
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
 * Multi-image field — Designer `multi-addendum.md` (M5 + sortable grid).
 *
 * The URL array *is* the order: index 0 is the primary image and `position` in
 * `product_media`; there is no separate `primary` flag to drift from it. The
 * grid renders that array, sorted by the caller from the server's `position`,
 * which is what fixes the old "preview shows one image, set-main does nothing"
 * path: there is no separate preview state at all.
 *
 * Drag is a `@dnd-kit/react` sortable list (ids are URLs, never indexes) with a
 * drag handle; the ←/→ buttons stay as the guaranteed keyboard/mobile path.
 * Dropping commits one `onChange`; Esc/drop-outside changes nothing.
 */

const MAX_IMAGES = 20;
const UNDO_TIMEOUT_MS = 7000;

/**
 * TASK-15.3: the drag overlay is measured from the tile that is being dragged
 * on drag start, instead of a hardcoded `w-24`. `null` means there is no layout
 * to measure (jsdom, or a tile that has not painted yet); the caller then keeps
 * the responsive fallback width.
 */
export const tileBounds = (
  element: Element | null,
): { readonly width: number; readonly height: number } | null => {
  if (!(element instanceof HTMLElement)) return null;

  const { width, height } = element.getBoundingClientRect();

  return width > 0 && height > 0 ? { width, height } : null;
};

const fileName = (url: string): string =>
  mediaDisplayName(url.split("?")[0]?.split("/").pop() ?? "");

interface RemovedImage {
  readonly url: string;
  readonly index: number;
}

interface SortableTileProps {
  readonly url: string;
  readonly index: number;
  readonly locked: boolean;
  readonly dragging: boolean;
  readonly broken: boolean;
  readonly onRemove: (index: number) => void;
  readonly onMakePrimary: (index: number) => void;
  readonly onBroken: (url: string) => void;
}

const SortableTile = ({
  url,
  index,
  locked,
  dragging,
  broken,
  onRemove,
  onMakePrimary,
  onBroken,
}: SortableTileProps): ReactNode => {
  const { t } = useLocale();
  const { ref, handleRef, isDragSource, isDropTarget } = useSortable({
    id: url,
    index,
    disabled: locked,
  });

  const isPrimary = index === 0;
  const name = fileName(url);

  return (
    <li
      ref={ref}
      className={cn("group relative", isDragSource && "opacity-40")}
      data-testid={`image-multi-tile-${index}`}
    >
      <div
        className={cn(
          "relative aspect-square overflow-hidden rounded-lg border bg-muted",
          isDragSource ? "border-dashed border-accent" : "border-border",
          isDropTarget && "ring-2 ring-accent",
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
            alt={name}
            loading="lazy"
            className="size-full object-cover"
            onError={() => onBroken(url)}
          />
        )}

        {!locked ? (
          <>
            {/* Primary-star top-left; filled when this tile is index 0. */}
            <Button
              type="button"
              variant="secondary"
              size="icon-xs"
              className={cn(
                "absolute top-1.5 left-1.5 z-10 rounded-full shadow-sm backdrop-blur",
                isPrimary
                  ? "bg-accent text-accent-foreground"
                  : "bg-surface/90 text-fg-secondary",
              )}
              aria-label={
                isPrimary
                  ? t("media.multi.primary")
                  : t("media.multi.make_primary")
              }
              aria-pressed={isPrimary}
              title={
                isPrimary
                  ? t("media.multi.primary")
                  : t("media.multi.make_primary")
              }
              data-testid={`image-multi-primary-${index}`}
              disabled={dragging}
              onClick={() => onMakePrimary(index)}
            >
              <StarIcon
                aria-hidden="true"
                className={cn(isPrimary && "fill-current")}
              />
            </Button>

            {/* Remove top-right; the only destructive control on the tile. */}
            <Button
              type="button"
              variant="secondary"
              size="icon-xs"
              className="absolute top-1.5 right-1.5 z-10 rounded-full bg-surface/90 text-destructive shadow-sm backdrop-blur"
              aria-label={`${t("media.multi.remove")} ${index + 1}`}
              title={t("media.multi.remove")}
              data-testid={`image-multi-remove-${index}`}
              disabled={dragging}
              onClick={() => onRemove(index)}
            >
              <XIcon aria-hidden="true" />
            </Button>

            {/* Mobile uses the same handle: dnd-kit's touch sensor needs a
                250ms hold before it starts, so a swipe still scrolls. */}
            <button
              ref={handleRef}
              type="button"
              aria-label={`${t("media.multi.drag")} ${index + 1}`}
              title={t("media.multi.drag")}
              data-testid={`image-multi-drag-${index}`}
              className="absolute right-1.5 bottom-1.5 grid size-6 cursor-grab place-items-center rounded-full bg-surface/90 text-fg-secondary shadow-sm backdrop-blur active:cursor-grabbing max-sm:size-8"
            >
              <GripVerticalIcon aria-hidden="true" className="size-3.5" />
            </button>
          </>
        ) : null}
      </div>
    </li>
  );
};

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
  const [failedUrls, setFailedUrls] = useState<readonly string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [overlayBounds, setOverlayBounds] = useState<{
    readonly width: number;
    readonly height: number;
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Where focus should land once the removed tile is gone (-1 = the add button).
  const pendingFocusRef = useRef<number | null>(null);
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

  const makePrimary = (index: number): void => {
    if (index === 0) return;

    const next = [...value];
    const [moved] = next.splice(index, 1);

    next.unshift(moved);
    onChange(next);
    setAnnouncement(t("media.multi.is_primary"));
  };

  useEffect(() => {
    const target = pendingFocusRef.current;

    if (target === null) return;

    pendingFocusRef.current = null;

    const element =
      target < 0
        ? document.getElementById(addId)
        : document.querySelector<HTMLElement>(
            `[data-testid="image-multi-drag-${target}"]`,
          );

    element?.focus();
  }, [value, addId]);

  const removeAt = (index: number): void => {
    const url = value[index];
    const next = value.filter((_, itemIndex) => itemIndex !== index);

    pendingFocusRef.current =
      next.length === 0 ? -1 : Math.min(index, next.length - 1);
    onChange(next);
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

      <p
        role="status"
        aria-live="polite"
        className="sr-only"
        data-testid="image-multi-live"
      >
        {announcement}
      </p>

      <DragDropProvider
        onDragStart={(event) => {
          setDragging(true);

          const source = event.operation.source;

          if (isSortable(source)) {
            setOverlayBounds(
              tileBounds(
                document.querySelector(
                  `[data-testid="image-multi-tile-${source.initialIndex}"]`,
                ),
              ),
            );
            setAnnouncement(
              t("media.multi.dragging").replace(
                "{index}",
                String(source.initialIndex + 1),
              ),
            );
          }
        }}
        onDragEnd={(event) => {
          setDragging(false);

          if (event.operation.canceled) {
            setAnnouncement(t("media.multi.cancelled"));

            return;
          }

          const source = event.operation.source;

          if (!isSortable(source)) return;

          const movedUrl = value[source.initialIndex];
          const next = move([...value], event);
          const position = next.indexOf(movedUrl);

          if (position === -1 || position === source.initialIndex) {
            return;
          }

          onChange(next);
          setAnnouncement(
            t("media.multi.dropped").replace(
              "{position}",
              String(position + 1),
            ),
          );
        }}
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {value.map((url, index) => (
            <SortableTile
              key={url}
              url={url}
              index={index}
              locked={locked}
              dragging={dragging}
              broken={failedUrls.includes(url)}
              onRemove={removeAt}
              onMakePrimary={makePrimary}
              onBroken={(brokenUrl) =>
                setFailedUrls((current) =>
                  current.includes(brokenUrl)
                    ? current
                    : [...current, brokenUrl],
                )
              }
            />
          ))}

          {locked && value.length === 0 ? (
            <li
              className="col-span-2 flex aspect-square w-full items-center justify-center rounded-lg border border-dashed border-border bg-surface p-2 text-center text-xs text-fg-secondary sm:col-span-4"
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

        <DragOverlay>
          {(source) => (
            <div
              data-testid="image-multi-overlay"
              className={cn(
                "scale-[1.03] overflow-hidden rounded-lg shadow-xl ring-2 ring-accent",
                overlayBounds === null && "aspect-square w-24",
              )}
              style={
                overlayBounds === null
                  ? undefined
                  : { width: overlayBounds.width, height: overlayBounds.height }
              }
            >
              <img
                src={String(source.id)}
                alt=""
                className="size-full object-cover"
              />
            </div>
          )}
        </DragOverlay>
      </DragDropProvider>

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
        triggerId={addId}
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
