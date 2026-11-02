import { z } from "zod";

/**
 * Invite form contract — moved out of `components/invite-dialog.tsx` so the
 * dialog is a view and the validation lives with the feature's other schema.
 * Same schema as before, no behaviour change.
 */
export const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["manager", "fulfillment", "marketing"]),
});

export type InviteValues = z.infer<typeof inviteSchema>;

/**
 * §4.17 tab contract. The tab lives in the URL (`?tab=`), not in component
 * state: a link to the tax table must open the tax table, and the back button
 * must walk back through the tabs the operator visited.
 */
export const SETTINGS_TABS = [
  "general",
  "locations",
  "shipping",
  "tax",
  "payments",
  "staff",
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export const SETTINGS_TAB_KEYS: Record<SettingsTab, string> = {
  general: "settings.tab_general",
  locations: "settings.tab_locations",
  shipping: "settings.tab_shipping",
  tax: "settings.tab_tax",
  payments: "settings.tab_payments",
  staff: "settings.tab_staff",
};

export const SETTINGS_SEARCH_DEFAULTS = { tab: "staff" } as const;

export const settingsSearchFrom = (search: Record<string, unknown>) => ({
  tab: SETTINGS_TABS.includes(search.tab as SettingsTab)
    ? (search.tab as SettingsTab)
    : SETTINGS_SEARCH_DEFAULTS.tab,
});

export interface SettingsSearch {
  readonly tab: SettingsTab;
}
