import { useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import {
  ImagePlusIcon,
  Loader2Icon,
  SearchIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react";

import { InlineAlert } from "@/components/inline-alert";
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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaLibrary } from "@/hooks/use-media-library";
import type { MediaUsageReference } from "@/hooks/use-media-library";
import type { PresignScope } from "@/hooks/use-media-upload";
import { useLocale } from "@/i18n/context";
import {
  ACCEPTED_IMAGE_TYPES,
  isAcceptedImage,
  MAX_UPLOAD_BYTES,
} from "@/lib/media";

import { compressImageFile } from "./compress";
import { ImageLibraryGrid, mediaDisplayName } from "./image-library-grid";
import type { ImageLibraryItem } from "./image-library-grid";

/**
 * Picker half of `ImageSelect` — Designer spec §3–§5.
 *
 * One merged view, no tabs: search plus an upload button share the top row and
 * the scope's library (`media.listObjects`, cursor-paged and infinitely
 * scrolled while the query is empty) fills the grid below. Uploading reuses the
 * existing compression + presigned-POST path (`compressImageFile` + the `upload`
 * seam handed in by `useMediaUpload`) and lands as a tile at the front of the
 * grid.
 *
 * Nothing applies itself: picking a tile only marks it, and `onSelect` fires on
 * **Dùng ảnh này** — one `onChange` per completed action, as the contract says.
 * Deletes are the only destructive action, always behind a confirm, and a 409
 * keeps the image and names the records that still point at it.
 */

/**
 * TASK-15.2b: the 409 payload carries `type` (product/collection/banner) next to
 * the label. Two entities can share a title, so the panel names the kind with
 * localized copy (never the raw enum) and, for banners, which slot the image is
 * used in.
 */
const ENTITY_LABEL_KEY: Readonly<Record<MediaUsageReference["type"], string>> =
  {
    product: "media.entity.product",
    collection: "media.entity.collection",
    banner: "media.entity.banner",
  };

const SLOT_LABEL_KEY: Readonly<Record<string, string | undefined>> = {
  desktop_image_url: "media.delete.slot_desktop",
  mobile_image_url: "media.delete.slot_mobile",
};

interface UploadRow {
  readonly id: string;
  readonly file: File;
  readonly previewUrl: string | null;
  readonly status: "pending" | "uploading" | "done" | "error";
  readonly errorKey?: string;
  readonly url?: string;
}

/**
 * The popup is portalled and mounts after the dialog's own effect has run, so
 * focusing from the dialog component finds a null ref. This tiny child lives
 * inside the panel: its effect runs on the commit that actually attaches the
 * input, and nowhere else. (`initialFocus` on the popup instead moved the
 * capture of the trigger, which broke focus restore on close — TASK-15.13.)
 */
const FocusOnMount = ({
  target,
}: {
  readonly target: RefObject<HTMLInputElement | null>;
}): null => {
  useEffect(() => {
    target.current?.focus();
  }, [target]);

  return null;
};

/**
 * Infinite-scroll accelerator. Its own component so the effect runs on the
 * commit that actually attaches the sentinel (the dialog is portalled, so a
 * dialog-level effect would find a null ref). The manual "Tải thêm" button stays
 * as the keyboard/a11y fallback and this is skipped where IO is unavailable.
 */
const InfiniteSentinel = ({
  enabled,
  onIntersect,
}: {
  readonly enabled: boolean;
  readonly onIntersect: () => void;
}): ReactNode => {
  const nodeRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onIntersect);

  useEffect(() => {
    callbackRef.current = onIntersect;
  });

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver !== "function") return;

    const node = nodeRef.current;

    if (node === null) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          callbackRef.current();
        }
      },
      { rootMargin: "200px" },
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [enabled]);

  return (
    <div
      ref={nodeRef}
      className="h-px w-full"
      data-testid="image-picker-sentinel"
    />
  );
};

interface ImageSelectDialogCommonProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /**
   * DOM id of the button that opens the picker. A controlled dialog has no
   * `Dialog.Trigger`, so Base UI cannot know where to return focus; this is
   * what `finalFocus` restores to on Esc/Cancel/Close (TASK-15.13).
   */
  readonly triggerId?: string;
  readonly scope: PresignScope;
  readonly entityId?: string;
  /** `undefined` while storage is unknown or unconfigured — uploads stay off. */
  readonly upload: ((file: File) => Promise<string>) | undefined;
  readonly storageConfigured: boolean | undefined;
  readonly missingStorageKeys: readonly string[];
  /** Fired after the server confirmed an object is gone (multi removes it). */
  readonly onObjectDeleted?: (url: string) => void;
}

export interface ImageSelectDialogSingleProps extends ImageSelectDialogCommonProps {
  readonly multiple?: false;
  readonly value: string | null;
  /** Confirmed URL, or `null` when the current object was deleted. */
  readonly onSelect: (value: string | null) => void;
}

export interface ImageSelectDialogMultipleProps extends ImageSelectDialogCommonProps {
  readonly multiple: true;
  readonly value: readonly string[];
  /** Selection cap; a longer incoming value is kept as-is, never truncated. */
  readonly max?: number;
  readonly onSelect: (value: readonly string[]) => void;
}

export type ImageSelectDialogProps =
  ImageSelectDialogSingleProps | ImageSelectDialogMultipleProps;

/** Spec: a gallery never silently loses images beyond the cap. */
const DEFAULT_MAX_IMAGES = 20;

/** Which message the row should show before any upload is attempted. */
const invalidFileKey = (file: File): string | null => {
  if (file.size > MAX_UPLOAD_BYTES) return "media.upload.file_too_large";
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type))
    return "media.upload.file_type";

  return null;
};

export const ImageSelectDialog = (props: ImageSelectDialogProps): ReactNode => {
  const {
    open,
    onOpenChange,
    triggerId,
    scope,
    upload,
    storageConfigured,
    missingStorageKeys,
    onObjectDeleted,
  } = props;
  const { t } = useLocale();
  const library = useMediaLibrary(scope, { enabled: open });

  const multiple = props.multiple === true;
  const max = props.multiple === true ? (props.max ?? DEFAULT_MAX_IMAGES) : 1;
  const singleValue = props.multiple === true ? null : props.value;
  const initialSelection: readonly string[] =
    props.multiple === true
      ? [...props.value]
      : props.value === null
        ? []
        : [props.value];

  const [query, setQuery] = useState("");
  const [selectedUrls, setSelectedUrls] =
    useState<readonly string[]>(initialSelection);
  const [deleteTarget, setDeleteTarget] = useState<ImageLibraryItem | null>(
    null,
  );
  const [rows, setRows] = useState<readonly UploadRow[]>([]);
  const [uploading, setUploading] = useState(false);
  const [skippedCount, setSkippedCount] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const rowSeqRef = useRef(0);

  const storageMissing =
    storageConfigured === false || missingStorageKeys.length > 0;
  const canUpload = upload !== undefined && !storageMissing;

  const releasePreview = (url: string | null): void => {
    if (url === null) return;

    previewUrlsRef.current.delete(url);
    if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
  };

  useEffect(
    () => () => {
      for (const url of [...previewUrlsRef.current]) releasePreview(url);
    },
    [],
  );

  const createPreview = (file: File): string | null => {
    if (typeof URL.createObjectURL !== "function") return null;

    const url = URL.createObjectURL(file);
    previewUrlsRef.current.add(url);

    return url;
  };

  const updateRow = (id: string, patch: Partial<UploadRow>): void => {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const runUpload = async (row: UploadRow): Promise<string | null> => {
    if (upload === undefined) return null;

    updateRow(row.id, { status: "uploading", errorKey: undefined });

    try {
      // Same path as every other upload surface: downscale to WebP 85%,
      // 2000px in the browser before the presigned POST.
      const compressed =
        typeof createImageBitmap === "function"
          ? await compressImageFile(row.file)
          : row.file;
      const url = await upload(compressed);

      updateRow(row.id, { status: "done", url });

      return url;
    } catch {
      updateRow(row.id, {
        status: "error",
        errorKey: "media.upload.file_failed",
      });

      return null;
    }
  };

  /**
   * Applies uploaded URLs in upload order. `selectedUrls` grows by as many as
   * the cap allows; the rest stay in the grid but unselected and are counted so
   * the dialog can say how many were skipped.
   */
  const applyUploadedUrls = (urls: readonly string[]): number => {
    if (urls.length === 0) return 0;

    if (!multiple) {
      setSelectedUrls([urls[urls.length - 1]]);

      return urls.length - 1;
    }

    const room = Math.max(0, max - selectedUrls.length);
    const accepted = urls.slice(0, room);

    setSelectedUrls((current) => {
      const next = [...current];

      for (const url of accepted) {
        if (next.length < max && !next.includes(url)) next.push(url);
      }

      return next;
    });

    return urls.length - accepted.length;
  };

  const handleFiles = async (files: readonly File[]): Promise<void> => {
    if (upload === undefined) return;
    if (files.length === 0) return;

    setUploading(true);
    setSkippedCount(0);

    const uploadedUrls: string[] = [];

    for (const file of files) {
      rowSeqRef.current += 1;

      const invalidKey = invalidFileKey(file);
      const row: UploadRow = {
        id: `upload-${rowSeqRef.current}`,
        file,
        previewUrl: createPreview(file),
        status: invalidKey === null ? "pending" : "error",
        errorKey: invalidKey ?? undefined,
      };

      setRows((current) => [...current, row]);

      // Never call the API for a file we already know S3 will reject.
      if (invalidKey !== null || !isAcceptedImage(file.type, file.size)) {
        continue;
      }

      const url = await runUpload(row);

      if (url !== null) uploadedUrls.push(url);
    }

    setUploading(false);

    if (uploadedUrls.length > 0) {
      // Auto-select every uploaded object, in upload order (the grid merges
      // them from the rows, since S3 may not return them on the first page).
      setSkippedCount(applyUploadedUrls(uploadedUrls));
    }
  };

  const requestDelete = (item: ImageLibraryItem): void => {
    library.clearDeleteFailure();
    setDeleteTarget(item);
  };

  const confirmDelete = (): void => {
    const target = deleteTarget;

    if (target === null) return;

    library.deleteImage(target.url, {
      onDeleted: () => {
        setDeleteTarget(null);
        setSelectedUrls((current) =>
          current.filter((item) => item !== target.url),
        );
        onObjectDeleted?.(target.url);

        // The single field cannot keep pointing at an object that is gone.
        if (target.url === singleValue && props.multiple !== true) {
          props.onSelect(null);
        }
      },
    });
  };

  const handlePick = (url: string): void => {
    setSelectedUrls((current) => {
      if (!multiple) return [url];
      // Clicking a chosen tile un-chooses it; the cap only blocks adding.
      if (current.includes(url)) return current.filter((item) => item !== url);
      if (current.length >= max) return current;

      return [...current, url];
    });
  };

  const handleConfirm = (): void => {
    if (selectedUrls.length === 0) return;

    if (props.multiple === true) {
      props.onSelect(selectedUrls);
    } else {
      props.onSelect(selectedUrls[0] ?? null);
    }

    onOpenChange(false);
  };

  const libraryItems: readonly ImageLibraryItem[] = library.items.map(
    (item) => ({ key: item.key, url: item.url, name: item.name }),
  );

  const uploadedItems: readonly ImageLibraryItem[] = rows
    .filter((row) => row.status === "done" && row.url !== undefined)
    .map((row) => ({
      key: row.url ?? row.id,
      url: row.url ?? "",
      name: row.file.name,
    }))
    .filter(
      (item) => !libraryItems.some((existing) => existing.url === item.url),
    );

  const gridItems = [...uploadedItems, ...libraryItems];
  const uploadTiles = rows.filter((row) => row.status !== "done");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems =
    normalizedQuery.length === 0
      ? gridItems
      : gridItems.filter((item) =>
          item.name.toLowerCase().includes(normalizedQuery),
        );

  const deleteFailure = library.deleteFailure;
  const deleting = library.isDeleting;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          data-testid="image-picker"
          finalFocus={
            triggerId === undefined
              ? undefined
              : () => document.getElementById(triggerId)
          }
          className="flex h-[85vh] max-h-[85vh] flex-col gap-0 p-0 sm:h-[640px] sm:max-w-[720px] max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none"
        >
          <DialogHeader className="shrink-0 border-b border-border px-4 py-3">
            <DialogTitle className="text-base font-semibold">
              {t("media.library.title")}
            </DialogTitle>
          </DialogHeader>

          {storageMissing ? (
            <div className="shrink-0 px-4 pt-3">
              <InlineAlert
                tone="info"
                message={`${t("media.upload_unavailable")} ${missingStorageKeys.join(", ")}`}
                testId="image-upload-disabled"
              />
            </div>
          ) : null}

          <div className="flex shrink-0 flex-col gap-2 px-4 py-3">
            <FocusOnMount target={searchRef} />

            <div className="flex items-center justify-between gap-3">
              <div className="relative w-full max-w-[320px]">
                <SearchIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("media.library.search")}
                  aria-label={t("media.library.search")}
                  data-testid="image-picker-search"
                  className="h-8 pl-8"
                />
                {query.length > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="absolute top-1/2 right-1 -translate-y-1/2"
                    aria-label={t("media.library.clear_search")}
                    data-testid="image-picker-search-clear"
                    onClick={() => setQuery("")}
                  >
                    <XIcon aria-hidden="true" />
                  </Button>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_IMAGE_TYPES.join(",")}
                  className="sr-only"
                  aria-label={t("media.library.tab_upload")}
                  data-testid="image-upload-input"
                  disabled={!canUpload || uploading}
                  onChange={(event) => {
                    // `FileList` is live: resetting the input value empties it,
                    // so the snapshot has to happen before the reset (QC e2e).
                    const files = [...(event.target.files ?? [])];
                    event.target.value = "";
                    void handleFiles(files);
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  data-testid="image-upload-pick"
                  disabled={!canUpload || uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? (
                    <Loader2Icon className="animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlusIcon aria-hidden="true" />
                  )}
                  {uploading
                    ? t("media.upload.loading")
                    : t("media.library.empty_cta")}
                </Button>
              </div>
            </div>

            {skippedCount > 0 ? (
              <InlineAlert
                tone="info"
                message={t("media.upload.skipped").replace(
                  "{count}",
                  String(skippedCount),
                )}
                onDismiss={() => setSkippedCount(0)}
                dismissLabel={t("media.dismiss")}
                testId="image-upload-skipped"
              />
            ) : null}

            {uploadTiles.length > 0 ? (
              <ul className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {uploadTiles.map((row) => {
                  const index = rows.indexOf(row);

                  return (
                    <li
                      key={row.id}
                      data-testid={`image-upload-row-${index}`}
                      className="relative aspect-square overflow-hidden rounded-md border border-border bg-muted"
                      title={row.file.name}
                    >
                      {row.previewUrl === null ? (
                        <span className="flex size-full items-center justify-center">
                          <ImagePlusIcon
                            aria-hidden="true"
                            className="text-muted-foreground"
                          />
                        </span>
                      ) : (
                        <img
                          src={row.previewUrl}
                          alt={row.file.name}
                          className="size-full object-cover opacity-60"
                        />
                      )}

                      {row.status === "uploading" ? (
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/60 text-2xs">
                          <Loader2Icon
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                          {t("media.uploading")}
                        </span>
                      ) : null}

                      {row.status === "error" ? (
                        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background/80 p-1 text-center text-2xs text-destructive">
                          {t(row.errorKey ?? "media.upload.file_failed")}
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            data-testid={`image-upload-retry-${index}`}
                            disabled={uploading || !canUpload}
                            onClick={() => {
                              // A retried file must land in the selection too,
                              // otherwise the success tile uploads to nothing.
                              void runUpload(row).then((url) => {
                                if (url !== null) applyUploadedUrls([url]);
                              });
                            }}
                          >
                            {t("media.upload.retry")}
                          </Button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-4"
            aria-busy={library.isLoading || library.isFetchingNextPage}
          >
            {library.isLoading ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {Array.from({ length: 8 }, (_, index) => (
                  <Skeleton key={index} className="aspect-square rounded-md" />
                ))}
              </div>
            ) : null}

            {library.isError ? (
              <div className="flex flex-col items-start gap-2">
                <InlineAlert
                  tone={storageMissing ? "info" : "error"}
                  message={
                    storageMissing
                      ? `${t("media.upload_unavailable")} ${missingStorageKeys.join(", ")}`
                      : t("media.library.load_failed")
                  }
                  testId="image-picker-error"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={library.refetch}
                >
                  {t("media.library.retry")}
                </Button>
              </div>
            ) : null}

            {!library.isLoading &&
            !library.isError &&
            gridItems.length === 0 ? (
              <Empty data-testid="image-picker-empty">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ImagePlusIcon aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>{t("media.library.empty_title")}</EmptyTitle>
                  <EmptyDescription>
                    {t("media.library.empty_body")}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    type="button"
                    size="sm"
                    data-testid="image-picker-empty-upload"
                    disabled={!canUpload}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {t("media.library.empty_cta")}
                  </Button>
                </EmptyContent>
              </Empty>
            ) : null}

            {gridItems.length > 0 && filteredItems.length === 0 ? (
              <div
                className="flex flex-col items-center gap-2 py-10 text-center"
                data-testid="image-picker-no-results"
              >
                <SearchXIcon
                  aria-hidden="true"
                  className="text-muted-foreground"
                />
                <p className="text-sm">{t("media.library.no_results")}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuery("")}
                >
                  {t("media.library.clear_search")}
                </Button>
              </div>
            ) : null}

            {filteredItems.length > 0 ? (
              <ImageLibraryGrid
                items={filteredItems}
                selectedUrls={selectedUrls}
                multiple={multiple}
                atLimit={multiple && selectedUrls.length >= max}
                currentUrl={multiple ? null : singleValue}
                onPick={handlePick}
                onRequestDelete={requestDelete}
                deletingUrl={library.deletingUrl}
                t={t}
              />
            ) : null}

            <InfiniteSentinel
              enabled={
                normalizedQuery.length === 0 &&
                library.hasNextPage &&
                !library.isFetchingNextPage
              }
              onIntersect={library.fetchNextPage}
            />

            {library.hasNextPage ? (
              <div className="mt-4 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="image-picker-load-more"
                  disabled={library.isFetchingNextPage}
                  onClick={library.fetchNextPage}
                >
                  {library.isFetchingNextPage
                    ? t("media.library.loading_more")
                    : normalizedQuery.length > 0
                      ? t("media.library.search_more")
                      : t("media.library.load_more")}
                </Button>
              </div>
            ) : null}

            {!library.hasNextPage && gridItems.length > 0 ? (
              <p
                className="mt-4 text-center text-xs text-muted-foreground"
                data-testid="image-picker-end"
              >
                {t("media.library.end")}
              </p>
            ) : null}

            {library.isFetchingNextPage ? (
              <p
                role="status"
                className="mt-2 text-center text-xs text-muted-foreground"
                data-testid="image-picker-loading-more"
              >
                {t("media.library.loading_more")}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3">
            <span
              className="text-xs text-muted-foreground"
              data-testid="image-picker-count"
            >
              {filteredItems.length} {t("media.library.count_suffix")} ·{" "}
              {multiple
                ? `${t("media.library.selected_prefix")} ${selectedUrls.length} ${t("media.library.count_suffix")}`
                : selectedUrls.length === 0
                  ? t("media.library.selected_none")
                  : t("media.library.selected_one")}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                data-testid="image-picker-cancel"
                onClick={() => onOpenChange(false)}
              >
                {t("media.library.cancel")}
              </Button>
              <Button
                type="button"
                data-testid="image-picker-confirm"
                disabled={selectedUrls.length === 0}
                onClick={handleConfirm}
              >
                {multiple
                  ? t("media.library.confirm_many").replace(
                      "{count}",
                      String(selectedUrls.length),
                    )
                  : t("media.library.confirm")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null);
            library.clearDeleteFailure();
          }
        }}
      >
        <AlertDialogContent data-testid="image-delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("media.delete.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("media.delete.body")}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleteTarget !== null ? (
            <p className="font-mono text-2xs break-all text-fg-secondary">
              {mediaDisplayName(deleteTarget.name)}
            </p>
          ) : null}

          {deleteFailure?.kind === "in_use" ? (
            <div
              className="rounded-md border border-warning/40 bg-warning-soft p-3"
              data-testid="image-delete-in-use"
            >
              <p className="text-sm font-semibold text-warning">
                {t("media.delete.in_use_title")}
              </p>
              <p className="mt-1 text-xs text-fg-secondary">
                {t("media.delete.in_use_body")}
              </p>
              <ul className="mt-2 flex flex-col gap-1">
                {deleteFailure.usage.map((reference) => {
                  const slotKey = SLOT_LABEL_KEY[reference.field];

                  return (
                    <li
                      key={`${reference.table}-${reference.field}-${reference.id}`}
                      className="flex flex-wrap items-baseline gap-1 text-xs"
                      data-testid="image-delete-usage"
                    >
                      <span className="font-medium text-foreground">
                        {t(ENTITY_LABEL_KEY[reference.type])}
                      </span>
                      <span className="break-all text-fg-secondary">
                        {reference.label}
                      </span>
                      {slotKey === undefined ? null : (
                        <span className="text-fg-secondary">
                          ({t(slotKey)})
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {deleteFailure?.kind === "forbidden" ? (
            <InlineAlert
              tone="error"
              message={t("media.delete.forbidden")}
              testId="image-delete-forbidden"
            />
          ) : null}

          {deleteFailure?.kind === "unknown" ? (
            <div className="flex flex-col gap-2">
              <InlineAlert
                tone="error"
                message={t("media.delete.failed")}
                testId="image-delete-error"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                data-testid="image-delete-retry"
                disabled={deleting || deleteTarget === null}
                onClick={confirmDelete}
              >
                {t("media.library.retry")}
              </Button>
            </div>
          ) : null}

          <AlertDialogFooter>
            <AlertDialogCancel
              data-testid="image-delete-cancel"
              // Spec §5: both buttons stay locked while the delete is in flight.
              disabled={deleting}
              onClick={() => {
                setDeleteTarget(null);
                library.clearDeleteFailure();
              }}
            >
              {deleteFailure === null
                ? t("media.library.cancel")
                : t("media.library.close")}
            </AlertDialogCancel>
            {deleteFailure === null ? (
              <AlertDialogAction
                data-testid="image-delete-confirm"
                disabled={deleting}
                onClick={(event) => {
                  // Keep the confirm open: a 409 must be shown in place.
                  event.preventDefault();
                  confirmDelete();
                }}
              >
                {deleting ? (
                  <>
                    <Loader2Icon className="animate-spin" aria-hidden="true" />
                    {t("media.delete.deleting")}
                  </>
                ) : (
                  t("media.delete.confirm")
                )}
              </AlertDialogAction>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
