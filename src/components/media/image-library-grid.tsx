import { useState } from "react";
import type { ReactNode } from "react";

import { cn } from "cn";
import { CheckIcon, ImageOffIcon, Loader2Icon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Translate } from "@/i18n/context";

/**
 * Presentational grid for the image library — Designer spec §3.1.
 *
 * One tile per object on the bucket. The tile is a `<button>` that selects; the
 * delete affordance is a **separate** button (a button inside a button is
 * invalid HTML and breaks keyboard + screen-reader navigation). The dialog owns
 * fetching and the delete confirm, so this stays testable without a network.
 */

export interface ImageLibraryItem {
  /** Object key — React key only, never sent to the server. */
  readonly key: string;
  /** Public URL that becomes the form value. */
  readonly url: string;
  /** Last path segment, used for the accessible name. */
  readonly name: string;
}

export interface ImageLibraryGridProps {
  readonly items: readonly ImageLibraryItem[];
  /** Ordered selection inside the picker (not yet confirmed). */
  readonly selectedUrls: readonly string[];
  /** Multi mode numbers the tiles instead of showing a check. */
  readonly multiple?: boolean;
  /** True when multi selection hit `max`: unselected tiles stop accepting picks. */
  readonly atLimit?: boolean;
  /** Current form value, rendered with an "in use" badge. */
  readonly currentUrl?: string | null;
  readonly onPick: (url: string) => void;
  readonly onRequestDelete: (item: ImageLibraryItem) => void;
  /** URL of the object currently being deleted, if any. */
  readonly deletingUrl?: string | null;
  readonly t: Translate;
}

const UUID_PREFIX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i;

/**
 * Object keys are `<folder>/<entityId>/<uuid>-<filename>`, so the stored `name`
 * carries a uuid prefix that means nothing to the operator (BE `api.md`).
 * Strip it for display and for the accessible name only — the URL keeps it.
 */
export const mediaDisplayName = (name: string): string =>
  name.replace(UUID_PREFIX, "");

const fileNameFromUrl = (url: string): string => {
  const lastSegment = url.split("?")[0]?.split("/").pop();

  return mediaDisplayName(
    lastSegment && lastSegment.length > 0 ? lastSegment : url,
  );
};

interface LibraryTileProps {
  readonly item: ImageLibraryItem;
  /** Suffix for the test ids: an index, "current" or "pinned-N". */
  readonly testSuffix: string;
  readonly selected: boolean;
  /** 1-based position in the selection, shown in multi mode. */
  readonly selectionIndex: number | null;
  readonly multiple: boolean;
  readonly atLimit: boolean;
  readonly current: boolean;
  readonly deleting: boolean;
  readonly onPick: (url: string) => void;
  readonly onRequestDelete: (item: ImageLibraryItem) => void;
  readonly t: Translate;
}

/**
 * One tile. Kept as its own component so a broken image only re-renders its own
 * tile; the URL is the state key, so a new URL resets the failure by itself.
 */
const LibraryTile = ({
  item,
  testSuffix,
  selected,
  selectionIndex,
  multiple,
  atLimit,
  current,
  deleting,
  onPick,
  onRequestDelete,
  t,
}: LibraryTileProps): ReactNode => {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const broken = brokenUrl === item.url;

  return (
    <li
      className={cn(
        "group relative",
        deleting && "pointer-events-none opacity-50",
      )}
    >
      <button
        type="button"
        data-testid={`image-picker-tile-${testSuffix}`}
        onClick={() => onPick(item.url)}
        disabled={broken || deleting}
        aria-pressed={selected}
        aria-disabled={atLimit && !selected ? true : undefined}
        aria-label={mediaDisplayName(item.name)}
        title={mediaDisplayName(item.name)}
        className={cn(
          "block aspect-square w-full overflow-hidden rounded-md border bg-muted transition-colors outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover",
          broken
            ? "border-warning bg-warning-soft"
            : "border-border hover:border-accent",
          selected && "ring-2 ring-accent ring-offset-2 ring-offset-popover",
          atLimit && !selected && "opacity-60",
        )}
      >
        {broken ? (
          <span
            className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center"
            data-testid={`image-picker-broken-${testSuffix}`}
          >
            <ImageOffIcon aria-hidden="true" className="text-warning" />
            <span className="text-2xs break-all text-warning">
              {t("media.library.broken")}
            </span>
          </span>
        ) : (
          <img
            src={item.url}
            alt=""
            loading="lazy"
            className={cn(
              "size-full object-cover transition-opacity",
              selected ? "opacity-100" : "opacity-100 group-hover:opacity-90",
            )}
            onError={() => setBrokenUrl(item.url)}
          />
        )}
      </button>

      {selected ? (
        <span
          className="pointer-events-none absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-2xs text-accent-foreground"
          data-testid={`image-picker-selection-${testSuffix}`}
        >
          {multiple ? (
            selectionIndex
          ) : (
            <CheckIcon aria-hidden="true" className="size-3" />
          )}
        </span>
      ) : null}

      {current ? (
        <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-sm bg-foreground/80 px-1.5 py-0.5 text-2xs text-background">
          {t("media.library.current")}
        </span>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="absolute top-1.5 right-1.5 z-10 rounded-full bg-surface/90 text-destructive opacity-0 shadow-sm backdrop-blur transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 max-sm:opacity-100"
        aria-label={`${t("media.library.delete_tile")} ${mediaDisplayName(item.name)}`}
        title={t("media.library.delete_tile")}
        data-testid={`image-picker-tile-delete-${testSuffix}`}
        disabled={deleting}
        onClick={() => onRequestDelete(item)}
      >
        {deleting ? (
          <Loader2Icon className="animate-spin" aria-hidden="true" />
        ) : (
          <Trash2Icon aria-hidden="true" />
        )}
      </Button>
    </li>
  );
};

export const ImageLibraryGrid = ({
  items,
  selectedUrls,
  multiple = false,
  atLimit = false,
  currentUrl = null,
  onPick,
  onRequestDelete,
  deletingUrl = null,
  t,
}: ImageLibraryGridProps): ReactNode => {
  const selectionIndexOf = (url: string): number | null => {
    const index = selectedUrls.indexOf(url);

    return index < 0 ? null : index + 1;
  };

  // A chosen/current image may sit on a page the operator has not loaded yet:
  // pin it first so "which image is in use?" and "un-choose it" stay reachable
  // without scrolling. Multi pins every selected URL, single pins its value.
  const pinnedUrls = [
    ...new Set([...(currentUrl === null ? [] : [currentUrl]), ...selectedUrls]),
  ].filter((url) => !items.some((item) => item.url === url));

  const pinnedItems: readonly ImageLibraryItem[] = pinnedUrls.map((url) => ({
    key: url,
    url,
    name: fileNameFromUrl(url),
  }));

  return (
    <ul
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
      data-testid="image-picker-grid"
    >
      {pinnedItems.map((pinned, pinnedIndex) => {
        const testSuffix =
          pinned.url === currentUrl ? "current" : `pinned-${pinnedIndex}`;

        return (
          <LibraryTile
            key={pinned.key}
            item={pinned}
            testSuffix={testSuffix}
            selected={selectionIndexOf(pinned.url) !== null}
            selectionIndex={selectionIndexOf(pinned.url)}
            multiple={multiple}
            atLimit={atLimit}
            current
            deleting={pinned.url === deletingUrl}
            onPick={onPick}
            onRequestDelete={onRequestDelete}
            t={t}
          />
        );
      })}

      {items.map((item, index) => (
        <LibraryTile
          key={item.key}
          item={item}
          testSuffix={String(index)}
          selected={selectionIndexOf(item.url) !== null}
          selectionIndex={selectionIndexOf(item.url)}
          multiple={multiple}
          atLimit={atLimit}
          current={item.url === currentUrl}
          deleting={item.url === deletingUrl}
          onPick={onPick}
          onRequestDelete={onRequestDelete}
          t={t}
        />
      ))}
    </ul>
  );
};
