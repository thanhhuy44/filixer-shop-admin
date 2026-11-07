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

  // Every blob URL this component created and has not released yet. Revoking is
  // a side effect, so it happens in handlers and in the unmount cleanup only —
  // never inside a state updater, which React may call more than once.
  const livePreviewsRef = useRef<Set<string>>(new Set());
  // Two files with the same name and mtime would collide on a name-derived key;
  // a counter is unique per drop and needs no secure-context browser API.
  const previewSeqRef = useRef(0);

  // `URL.createObjectURL` is not implemented by every test environment, and the
  // preview is a nicety: without it the upload still works, it just shows no
  // optimistic tile.
  const objectUrl = (file: File): string | null => {
    if (typeof URL.createObjectURL !== "function") return null;

    const url = URL.createObjectURL(file);
    livePreviewsRef.current.add(url);

    return url;
  };

  const releasePreview = (url: string | null): void => {
    if (url === null) return;

    livePreviewsRef.current.delete(url);
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  };

  // Unmount is the one exit no handler of ours runs, so whatever is still in
  // flight has to be released here — otherwise the blob outlives the component.
  useEffect(
    () => () => {
      for (const url of [...livePreviewsRef.current]) releasePreview(url);
    },
    [],
  );

  const dropPending = (id: string, url: string | null): void => {
    releasePreview(url);
    setPending((current) => current.filter((item) => item.id !== id));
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
        previewSeqRef.current += 1;
        const previewId = `pending-${previewSeqRef.current}`;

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

        dropPending(previewId, previewUrl);
        onUploaded?.(file, url);
      }
    } catch {
      // Debt 24: this used to be a bare `finally`, so a rejected upload left an
      // unhandled rejection in the console and nothing on screen — the user saw
      // a spinner stop and no image, with no way to tell why. The failure is
      // now stated, and the caller's own error surface (dialog `submitError`)
      // is not needed for it: the dropzone is where the action happened.
      for (const url of [...livePreviewsRef.current]) releasePreview(url);
      setPending([]);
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
          // Without a working upload seam this control only leads the user into
          // a form they cannot save: the presign throws 500 when storage is
          // unconfigured (BUG-1). Disabled, with the reason stated below it.
          disabled={uploading || !onUpload}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlusIcon aria-hidden="true" />
          {uploading ? t("media.uploading") : t("media.add")}
        </Button>
      </div>

      <label
        onDragOver={(event) => {
          if (!onUpload) return;
          event.preventDefault();
        }}
        onDrop={(event) => {
          if (!onUpload) return;
          event.preventDefault();
          void handleFiles(event.dataTransfer.files);
        }}
        data-disabled={onUpload ? undefined : true}
        className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border p-6 text-center data-disabled:opacity-60"
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={!onUpload}
          className="sr-only"
          aria-label={t("media.input")}
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <span className="text-sm">{t("media.dropzone")}</span>
        <span className="text-xs text-fg-secondary">{t("media.hint")}</span>
        {onUpload ? null : (
          <span
            className="text-xs text-warning"
            role="status"
            data-testid="media-upload-unavailable"
          >
            {t("media.upload_unavailable")}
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
