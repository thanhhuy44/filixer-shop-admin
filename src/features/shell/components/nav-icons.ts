import {
  Boxes,
  LayoutDashboard,
  Megaphone,
  Package,
  ScrollText,
  Settings,
  ShoppingCart,
  Ticket,
  Users,
  Warehouse,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { NavItem } from "../nav";

/**
 * Module icon per nav id. Kept out of `nav.ts` so that module stays pure data
 * with no React/lucide import (it is also used by non-UI code and tests), while
 * the sidebar can still render a real icon in the 64px collapsed rail.
 */
const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  orders: ShoppingCart,
  products: Package,
  collections: Boxes,
  inventory: Warehouse,
  customers: Users,
  discounts: Ticket,
  campaigns: Megaphone,
  settings: Settings,
  audit_logs: ScrollText,
};

export const iconForNavItem = (item: NavItem): LucideIcon =>
  NAV_ICONS[item.id] ?? LayoutDashboard;
