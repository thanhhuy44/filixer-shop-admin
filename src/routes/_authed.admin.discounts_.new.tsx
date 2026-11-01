import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { DiscountEditorRoute } from "@/features/discounts/editor";

/**
 * `/admin/discounts/new` — Screen 6 §4.6, create variant. The route only
 * decides the mode; the draft, the validation and the mutation live in the
 * feature (`editor.tsx`).
 */

const Page = (): ReactNode => <DiscountEditorRoute mode="create" />;

export const Route = createFileRoute("/_authed/admin/discounts_/new")({
  component: Page,
});
