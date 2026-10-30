import type { ReactNode } from "react";

import { createFileRoute } from "@tanstack/react-router";

import { SettingsPage } from "@/features/settings";
import { SettingsProvider } from "@/features/settings/context";

/**
 * `/admin/settings`. The shell (sidebar/header/locale) comes from `_authed`;
 * this route only assembles the feature module.
 */
const Page = (): ReactNode => (
  <SettingsProvider>
    <SettingsPage />
  </SettingsProvider>
);

export const Route = createFileRoute("/_authed/admin/settings")({
  component: Page,
});
