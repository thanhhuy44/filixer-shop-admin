import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { ModulePage } from "@/features/shell/components/module-page";

/**
 * `/admin/collections/new` — the editor itself ships in the follow-up PR, once
 * TASK-3.1's collection procedures exist. Until then this route keeps the list's
 * "create" action honest: it navigates somewhere real instead of a dead button.
 */

const Page = (): ReactNode => <ModulePage path="/admin/collections" />;

export const Route = createFileRoute("/_authed/admin/collections_/new")({
  component: Page,
});
