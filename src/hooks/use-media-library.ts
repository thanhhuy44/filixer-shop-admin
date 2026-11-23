import { useInfiniteQuery, useMutation } from "@tanstack/react-query";

import type { PresignScope } from "@/hooks/use-media-upload";
import { orpc } from "@/orpc/client";
import type { MediaObject } from "@/orpc/schema/media";

/**
 * Data layer for the image library — `ImageSelect` M2.
 *
 * Two server calls only: `media.listObjects` (cursor paging over the bucket
 * prefix for the scope) and `media.deleteObject` (URL → key → RBAC → reference
 * check → DeleteObject). Nothing here fetches on its own (`useEffect`-free):
 * the query is keyed by scope through oRPC's TanStack Query utils, so opening
 * the same scope twice reuses the cache and a delete invalidates it.
 */

export type MediaLibraryItem = MediaObject;

export interface MediaUsageReference {
  readonly type: "product" | "collection" | "banner";
  readonly table: "product_media" | "collections" | "campaign_banners";
  readonly field: string;
  readonly id: string;
  readonly label: string;
}

/** Why a delete was refused — mapped from the oRPC error, never guessed. */
export type MediaDeleteFailure =
  | { readonly kind: "in_use"; readonly usage: readonly MediaUsageReference[] }
  | { readonly kind: "forbidden" }
  | { readonly kind: "unknown" };

export interface DeleteImageOptions {
  /** Runs after the server confirmed the delete (used to clear a stale value). */
  readonly onDeleted?: () => void;
}

export interface MediaLibraryHandle {
  readonly items: readonly MediaLibraryItem[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly refetch: () => void;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
  readonly deleteImage: (url: string, options?: DeleteImageOptions) => void;
  readonly isDeleting: boolean;
  /** URL of the object being deleted right now, if any. */
  readonly deletingUrl: string | null;
  /** Last refusal, cleared on demand or by the next successful delete. */
  readonly deleteFailure: MediaDeleteFailure | null;
  readonly clearDeleteFailure: () => void;
}

const errorCodeOf = (error: unknown): string | null => {
  if (typeof error !== "object" || error === null) return null;

  const code = (error as { code?: unknown }).code;

  return typeof code === "string" ? code : null;
};

const isUsageReference = (value: unknown): value is MediaUsageReference => {
  if (typeof value !== "object" || value === null) return false;

  const reference = value as Record<string, unknown>;

  return (
    typeof reference.type === "string" &&
    typeof reference.table === "string" &&
    typeof reference.field === "string" &&
    typeof reference.id === "string" &&
    typeof reference.label === "string"
  );
};

/**
 * The 409 wire contract is `{ code: "MEDIA_IN_USE", data: { usage: [...] } }`.
 * Anything shaped differently is reported as a generic failure instead of being
 * rendered as if it were a usage list.
 */
export const mapDeleteError = (error: unknown): MediaDeleteFailure | null => {
  if (error === null || error === undefined) return null;

  const code = errorCodeOf(error);

  if (code === "MEDIA_IN_USE") {
    const data = (error as { data?: { usage?: unknown } }).data;
    const usage = Array.isArray(data?.usage) ? data.usage : [];

    return { kind: "in_use", usage: usage.filter(isUsageReference) };
  }

  if (code === "FORBIDDEN") {
    return { kind: "forbidden" };
  }

  return { kind: "unknown" };
};

export interface UseMediaLibraryOptions {
  /**
   * `false` while the picker is closed: the field is rendered on every edit
   * screen, and listing the bucket for each one would be a request the user
   * never asked for.
   */
  readonly enabled?: boolean;
}

export const useMediaLibrary = (
  scope: PresignScope,
  options?: UseMediaLibraryOptions,
): MediaLibraryHandle => {
  const listQuery = useInfiniteQuery(
    orpc.media.listObjects.infiniteOptions({
      input: (pageParam: string | undefined) => ({ scope, cursor: pageParam }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      enabled: options?.enabled ?? true,
    }),
  );

  const deleteMutation = useMutation(
    orpc.media.deleteObject.mutationOptions({
      onSuccess: () => {
        // The object is gone: page caches for every scope are now stale.
        void listQuery.refetch();
      },
    }),
  );

  // oRPC's inferred result type says `data` is always there; it is not while the
  // query is disabled (picker closed) or before the first page resolves. A
  // widened annotation keeps that truth without an eslint suppression.
  const infiniteData:
    | { readonly pages: { readonly items: readonly MediaLibraryItem[] }[] }
    | undefined = listQuery.data;
  const items = infiniteData?.pages.flatMap((page) => page.items) ?? [];

  const deleteImage = (
    url: string,
    deleteOptions?: DeleteImageOptions,
  ): void => {
    deleteMutation.mutate(
      { url },
      { onSuccess: () => deleteOptions?.onDeleted?.() },
    );
  };

  const handle: MediaLibraryHandle = {
    items,
    isLoading: listQuery.isLoading,
    isError: listQuery.isError,
    refetch: (): void => {
      void listQuery.refetch();
    },
    hasNextPage: listQuery.hasNextPage,
    isFetchingNextPage: listQuery.isFetchingNextPage,
    fetchNextPage: (): void => {
      void listQuery.fetchNextPage();
    },
    deleteImage,
    isDeleting: deleteMutation.isPending,
    deletingUrl: deleteMutation.isPending ? deleteMutation.variables.url : null,
    deleteFailure: mapDeleteError(deleteMutation.error),
    clearDeleteFailure: (): void => {
      deleteMutation.reset();
    },
  };

  return handle;
};
