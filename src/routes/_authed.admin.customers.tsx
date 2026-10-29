import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { ModulePage } from "@/features/shell/components/module-page";

const Page = (): ReactNode => <ModulePage path="/admin/customers" />;

export const Route = createFileRoute("/_authed/admin/customers")({
  component: Page,
});
