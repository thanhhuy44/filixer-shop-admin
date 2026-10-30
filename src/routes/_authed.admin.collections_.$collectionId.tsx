import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { ModulePage } from "@/features/shell/components/module-page";

/**
 * `/admin/collections/$collectionId` — editor placeholder, same reason as
 * `/admin/collections/new`: the route exists so row actions navigate, and the
 * real editor replaces this body in the follow-up PR after TASK-3.1.
 */

const Page = (): ReactNode => <ModulePage path="/admin/collections" />;

export const Route = createFileRoute(
  "/_authed/admin/collections_/$collectionId",
)({
  component: Page,
});
