import type { ReactNode } from "react";

import { createFileRoute, stripSearchParams } from "@tanstack/react-router";

import {
  INVENTORY_SEARCH_DEFAULTS,
  inventorySearchFrom,
} from "@/features/inventory/schema";
import { ModulePage } from "@/features/shell/components/module-page";

/**
 * `/admin/inventory` — the overview lands with TASK-4.2 (grid: variant ×
 * location, inline adjust, low-stock badge). What is settled here is the URL
 * contract, so the table PR adds `query.ts` and the views without touching this
 * file again. The body stays the module placeholder until then: a table with no
 * procedure behind it would be a fake screen.
 */

const Page = (): ReactNode => <ModulePage path="/admin/inventory" />;

export const Route = createFileRoute("/_authed/admin/inventory")({
  validateSearch: inventorySearchFrom,
  // Defaults are resolved by `validateSearch`, so without this every entry
  // would write `?q=&stockStatus=all&page=1&pageSize=20` into the URL and a
  // shared link would look filtered when nothing is filtered.
  search: {
    middlewares: [stripSearchParams(INVENTORY_SEARCH_DEFAULTS)],
  },
  component: Page,
});
