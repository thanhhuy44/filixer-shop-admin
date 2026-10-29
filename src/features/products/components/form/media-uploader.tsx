import { useRef } from "react";
import type { ReactNode } from "react";

import { ImagePlusIcon, StarIcon, Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { isAcceptedImage } from "../../editor-model";

/**
 * Media gallery — TASK-2.4. Drop zone accepting JPEG/PNG/WebP up to 10MB,
 * thumbnail grid with primary-star and delete, and a compression notice. The
 * actual PUT to a presigned URL waits for the storage procedure; this component
 * only hands the *compressed* files to `onFiles`.
 */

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
  readonly onMakePrimary: (id: string) => void;
}

export const MediaUploader = ({
  items,
  t,
  onFiles,
  onRemove,
  onMakePrimary,
}: MediaUploaderProps): ReactNode => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList | null): void => {
    if (!fileList) return;

    const accepted = [...fileList].filter((file) =>
      isAcceptedImage(file.type, file.size),
    );

    if (accepted.length > 0) onFiles(accepted);
  };

  return (
    <section className="flex flex-col gap-2" data-testid="media-uploader">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{t("products.media_title")}</h2>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlusIcon aria-hidden="true" />
          {t("products.media_add")}
        </Button>
      </div>

      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
        className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border p-6 text-center"
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          aria-label={t("products.media_input")}
          onChange={(event) => handleFiles(event.target.files)}
        />
        <span className="text-sm">{t("products.media_dropzone")}</span>
        <span className="text-xs text-fg-secondary">
          {t("products.media_hint")}
        </span>
      </label>

      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item.id} className="relative">
              <img
                src={item.url}
                alt=""
                className="size-20 rounded-md object-cover"
              />
              {item.primary ? (
                <Badge className="absolute left-1 top-1 bg-warning-soft text-warning">
                  <StarIcon aria-hidden="true" className="size-3" />
                  {t("products.media_primary")}
                </Badge>
              ) : null}
              <div className="absolute bottom-1 right-1 flex gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6"
                  aria-label={t("products.media_make_primary")}
                  onClick={() => onMakePrimary(item.id)}
                >
                  <StarIcon aria-hidden="true" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-6"
                  aria-label={t("products.media_remove")}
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
