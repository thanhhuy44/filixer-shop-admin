import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { CollectionEditorRoute } from "@/features/collections/editor";

/** `/admin/collections/new` — create mode, empty draft. */

const Page = (): ReactNode => <CollectionEditorRoute mode="create" />;

export const Route = createFileRoute("/_authed/admin/collections_/new")({
  component: Page,
});
