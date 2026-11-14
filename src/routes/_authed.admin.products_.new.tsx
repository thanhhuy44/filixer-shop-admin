import type { ReactNode } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { inventoryLocationsQueryOptions } from "@/features/inventory/query";
import { toCreateProductInput } from "@/features/products/adapters";
import { ProductEditor } from "@/features/products/editor";
import type {
  EditorDraft,
  StockLocationOption,
} from "@/features/products/editor";
import { prefetchRouteQuery } from "@/lib/route-prefetch";
import { orpc } from "@/orpc/client";

/**
 * `/admin/products/new` — creation view wired to `createProduct` and the
 * presigned-POST media procedure (both TASK-2.2). The browser compresses before
 * asking for a presign, so the policy's `Content-Type` matches the file it will
 * actually receive.
 */
const Page = (): ReactNode => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // The initial-stock picker needs real warehouses. Inactive ones are filtered
  // out here because the procedure refuses them (`unknown_location`), so offering
  // one would only produce a rejected save.
  const locations = useQuery(inventoryLocationsQueryOptions());
  const stockLocations: readonly StockLocationOption[] = (locations.data ?? [])
    .filter((location) => location.isActive)
    .map((location) => ({ id: location.id, name: location.name }));

  const create = useMutation(
    orpc.products.createProduct.mutationOptions({
      onSuccess: async () => {
        // List keys vary by ?q/?status, so invalidate the whole cache here;
        // narrowing it needs the exact input that was used for each key.
        await queryClient.invalidateQueries();
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        });
      },
    }),
  );

  const save = (draft: EditorDraft): void => {
    // Same fallback the picker shows, so the warehouse on screen is the one the
    // stock lands in.
    const stockLocationId =
      draft.stockLocationId === ""
        ? (stockLocations[0]?.id ?? "")
        : draft.stockLocationId;

    create.mutate(toCreateProductInput(draft, stockLocationId));
  };

  return (
    <ProductEditor
      stockLocations={stockLocations}
      onSave={save}
      onDiscard={() =>
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/products_/new")({
  /**
   * Server data: only the warehouse list. The initial-stock picker is part of
   * the form, so it has to be in the first HTML too — a disabled picker that
   * fills in after hydration is the same half-rendered page this task removes.
   *
   * Everything else on this screen is deliberately **client-only** (TASK-15.4
   * check): the draft (title, SKU, options, variants, image order) starts empty
   * in component state, and there is no `products.get` to prefetch because the
   * product does not exist yet. No extra loader belongs here; adding one would
   * only duplicate what the editor owns.
   */
  loader: ({ context }) =>
    prefetchRouteQuery(context.queryClient, inventoryLocationsQueryOptions()),
  component: Page,
});
