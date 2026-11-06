import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import { ImagePlusIcon, StarIcon, Trash2Icon } from "lucide-react";

import { InlineAlert } from "@/components/inline-alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { isAcceptedImage } from "@/lib/media";

import { compressImageFile } from "./compress";

/**
 * Media gallery — TASK-2.4. Drop zone (JPEG/PNG/WebP ≤ 10MB), thumbnail grid
 * with reorder (drag + keyboard buttons), primary star and delete.
 *
 * Upload seam: with `onUpload` the file is compressed (WebP 85%, 2000px) and
 * then handed over; the callback must resolve with the stored URL. Until the
 * presigned-URL procedure exists the caller passes nothing, the gallery keeps
 * local previews and shows the "upload not wired" hint instead of pretending.
 */

/** A tile that exists only while its file is in flight. */
interface PendingUpload {
  readonly id: string;
  readonly url: string;
  readonly name: string;
}

export interface MediaItem {
  readonly id: string;
  readonly url: string;
  readonly primary: boolean;
}

export interface MediaUploaderProps {
  readonly items: readonly MediaItem[];
  readonly t: (key: string) => string;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onRemove: (id: string) => void;
  readonly onMakePrimary?: (id: string) => void;
  readonly onMove?: (fromId: string, toId: string) => void;
  readonly onUpload?: (file: File) => Promise<string>;
  /**
   * Called once per file with the URL `onUpload` resolved to.
   *
   * Without it the stored URL had no way back into the form: the uploader
   * awaited the promise and dropped the value, `onFiles` (the local preview)
   * only runs when there is **no** uploader, so `draft.images` stayed empty —
   * the image was in the bucket and the product was saved without it (BUG-4).
   */
  readonly onUploaded?: (file: File, url: string) => void;
}

export const MediaUploader = ({
  items,
  t,
  onFiles,
  onRemove,
  onMakePrimary,
  onMove,
  onUpload,
  onUploaded,
}: MediaUploaderProps): ReactNode => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<readonly PendingUpload[]>([]);
  const [uploadErrorKey, setUploadErrorKey] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  // `URL.createObjectURL` is not implemented by every test environment, and the
  // preview is a nicety: without it the upload still works, it just shows no
  // optimistic tile.
  const objectUrl = (file: File): string | null =>
    typeof URL.createObjectURL === "function"
      ? URL.createObjectURL(file)
      : null;

  const releasePreview = (url: string | null): void => {
    if (url !== null && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  };

  // Blob URLs are leaks until revoked; keep the live set in a ref so the
  // unmount cleanup below does not need the state as a dependency.
  const pendingRef = useRef<readonly PendingUpload[]>([]);
  useEffect(() => {
    pendingRef.current = pending;
  }, [pending]);

  useEffect(
    () => () => {
      for (const item of pendingRef.current) releasePreview(item.url);
    },
    [],
  );

  const dropPending = (id: string): void => {
    setPending((current) => {
      const target = current.find((item) => item.id === id);
      releasePreview(target?.url ?? null);

      return current.filter((item) => item.id !== id);
    });
  };

  const handleFiles = async (fileList: FileList | null): Promise<void> => {
    if (!fileList) return;

    const accepted = [...fileList].filter((file) =>
      isAcceptedImage(file.type, file.size),
    );

    if (accepted.length === 0) return;

    if (!onUpload) {
      onFiles(accepted);
      return;
    }

    setUploading(true);
    setUploadErrorKey(null);
    try {
      for (const file of accepted) {
        const previewUrl = objectUrl(file);
        const previewId = `pending-${file.name}-${file.lastModified}`;

        if (previewUrl !== null) {
          setPending((current) => [
            ...current,
            { id: previewId, url: previewUrl, name: file.name },
          ]);
        }

        const compressed =
          typeof createImageBitmap === "function"
            ? await compressImageFile(file)
            : file;

        // The resolved URL is the whole point of the call: hand it back to the
        // form that owns the media list (BUG-4).
        const url = await onUpload(compressed);

        dropPending(previewId);
        onUploaded?.(file, url);
      }
    } catch {
      // Debt 24: this used to be a bare `finally`, so a rejected upload left an
      // unhandled rejection in the console and nothing on screen — the user saw
      // a spinner stop and no image, with no way to tell why. The failure is
      // now stated, and the caller's own error surface (dialog `submitError`)
      // is not needed for it: the dropzone is where the action happened.
      setPending((current) => {
        for (const item of current) releasePreview(item.url);

        return [];
      });
      setUploadErrorKey("media.upload_failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="flex flex-col gap-2" data-testid="media-uploader">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{t("media.title")}</h2>
        <Button
          size="sm"
          variant="secondary"
          data-testid="media-add"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlusIcon aria-hidden="true" />
          {uploading ? t("media.uploading") : t("media.add")}
        </Button>
      </div>

      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void handleFiles(event.dataTransfer.files);
        }}
        className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border p-6 text-center"
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          aria-label={t("media.input")}
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <span className="text-sm">{t("media.dropzone")}</span>
        <span className="text-xs text-fg-secondary">{t("media.hint")}</span>
        {onUpload ? null : (
          <span className="text-xs text-warning" role="status">
            {t("media.upload_pending")}
          </span>
        )}
      </label>

      {uploadErrorKey === null ? null : (
        <InlineAlert
          tone="error"
          testId="media-upload-error"
          message={t(uploadErrorKey)}
          dismissLabel={t("media.dismiss")}
          onDismiss={() => setUploadErrorKey(null)}
        />
      )}

      {pending.length > 0 ? (
        <ul data-testid="media-pending" className="flex flex-wrap gap-2">
          {pending.map((item) => (
            <li
              key={item.id}
              data-testid="media-pending-item"
              className="relative"
            >
              <img
                src={item.url}
                alt=""
                className="size-20 rounded-md object-cover opacity-50"
              />
              <span
                role="status"
                className="absolute inset-0 flex items-center justify-center rounded-md bg-background/40 text-2xs font-medium text-foreground"
              >
                {t("media.uploading")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {items.map((item, index) => (
            <li
              key={item.id}
              data-testid={`media-item-${item.id}`}
              draggable={Boolean(onMove)}
              onDragStart={() => setDraggedId(item.id)}
              onDragOver={(event) => {
                if (onMove) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (onMove && draggedId && draggedId !== item.id) {
                  onMove(draggedId, item.id);
                }
                setDraggedId(null);
              }}
              className="relative"
            >
              <img
                src={item.url}
                alt=""
                className="size-20 rounded-md object-cover"
              />
              {item.primary ? (
                <Badge className="absolute left-1 top-1 bg-warning-soft text-warning">
                  <StarIcon aria-hidden="true" className="size-3" />
                  {t("media.primary")}
                </Badge>
              ) : null}
              <div className="absolute bottom-1 right-1 flex gap-1">
                {onMove ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    aria-label={`${t("media.move_left")} ${index + 1}`}
                    disabled={index === 0}
                    onClick={() => {
                      if (index === 0) return;
                      onMove(item.id, items[index - 1].id);
                    }}
                  >
                    ←
                  </Button>
                ) : null}
                {onMove ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    aria-label={`${t("media.move_right")} ${index + 1}`}
                    disabled={index === items.length - 1}
                    onClick={() => {
                      if (index === items.length - 1) return;
                      onMove(item.id, items[index + 1].id);
                    }}
                  >
                    →
                  </Button>
                ) : null}
                {onMakePrimary ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    aria-label={t("media.make_primary")}
                    onClick={() => onMakePrimary(item.id)}
                  >
                    <StarIcon aria-hidden="true" />
                  </Button>
                ) : null}
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6"
                  aria-label={t("media.remove")}
                  onClick={() => onRemove(item.id)}
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
};
