import type { ReactNode } from "react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { ProductEditor } from "@/features/products/components/form/editor";

/**
 * `/admin/products/new` — creation view. `products_` keeps this route out of the
 * list route's tree; saving is a no-op until the catalog procedures land
 * (TASK-2.2), so the page only discards back to the list.
 */
const Page = (): ReactNode => {
  const navigate = useNavigate();

  const backToList = (): void => {
    void navigate({
      to: "/admin/products",
      search: { q: "", status: "all" },
    });
  };

  return <ProductEditor onDiscard={backToList} />;
};

export const Route = createFileRoute("/_authed/admin/products_/new")({
  component: Page,
});
