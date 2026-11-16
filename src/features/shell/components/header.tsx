import { useState } from "react";
import type { ReactNode } from "react";

import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { MoonIcon, SearchIcon, SunIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { Locale } from "@/i18n/locale";
import { authClient } from "@/lib/auth-client";

import { breadcrumbsFor } from "../breadcrumbs";
import type { NavItem, StaffRole } from "../nav";
import { Breadcrumbs } from "./breadcrumbs";

/**
 * Admin header — spec §3.1.
 *
 * Mobile: `SidebarTrigger` opens the registry sidebar's Sheet drawer.
 * Desktop: breadcrumb trail, command palette (⌘K), locale pill, theme toggle,
 * avatar menu with the role badge. Every primitive is a shadcn component.
 */

export interface HeaderProps {
  readonly role: StaffRole;
  readonly items: readonly NavItem[];
  readonly locale: Locale;
  readonly t: (key: string) => string;
  readonly onLocaleChange: (locale: Locale) => void;
}

const ROLE_LABEL_KEY: Record<StaffRole, string> = {
  owner: "shell.role.owner",
  manager: "shell.role.manager",
  fulfillment: "shell.role.fulfillment",
  marketing: "shell.role.marketing",
};

const ROLE_BADGE_TONE: Record<StaffRole, string> = {
  owner: "bg-accent-soft text-accent",
  manager: "bg-success-soft text-success",
  fulfillment: "bg-warning-soft text-warning",
  marketing: "bg-surface-raised text-fg-secondary",
};

export const Header = ({
  role,
  items,
  locale,
  t,
  onLocaleChange,
}: HeaderProps): ReactNode => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);

  const toggleTheme = (): void => {
    const root = document.documentElement;
    root.classList.toggle("dark");
    localStorage.setItem(
      "shop-admin-theme",
      root.classList.contains("dark") ? "dark" : "light",
    );
  };

  const goTo = (path: NavItem["path"]): void => {
    setPaletteOpen(false);
    void navigate({ to: path });
  };

  /**
   * The account menu's sign-out had no handler at all, so the item did nothing.
   * `authClient.signOut()` clears the session cookie first; navigating before it
   * settles would land on `/sign-in` with a live session and bounce back.
   */
  const signOut = async (): Promise<void> => {
    await authClient.signOut();
    await navigate({ to: "/sign-in" });
  };

  const crumbs = breadcrumbsFor(pathname);

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-border bg-surface px-3">
      <SidebarTrigger
        className="md:hidden"
        aria-label={t("shell.open_menu")}
        data-testid="header-menu-trigger"
      />
      <Separator
        orientation="vertical"
        // Only the mobile hamburger needs a divider: on desktop there is no
        // trigger on its left, so `md:block` left a stray 1px line floating at
        // the top-left of the content area. `data-vertical:self-stretch` also
        // pinned the 24px line to the top border, and `self-center` cannot beat
        // that variant — auto block margins do (they win over align-self).
        className="my-auto h-6 md:hidden"
        aria-hidden="true"
      />

      <div className="min-w-0 flex-1">
        <Breadcrumbs crumbs={crumbs} t={t} />
      </div>

      <Button
        variant="ghost"
        size="sm"
        className="hidden gap-2 md:flex"
        onClick={() => setPaletteOpen(true)}
        aria-keyshortcuts="Meta+K Control+K"
        data-testid="header-search-trigger"
      >
        <SearchIcon aria-hidden="true" />
        <span className="text-xs text-fg-secondary">
          {t("shell.search_placeholder")}
        </span>
        <Kbd>⌘K</Kbd>
      </Button>

      <div
        role="group"
        aria-label={t("shell.language")}
        className="flex items-center rounded-md border border-border p-0.5"
      >
        {(["vi", "en"] as const).map((value) => (
          <Button
            key={value}
            size="sm"
            variant={locale === value ? "secondary" : "ghost"}
            aria-pressed={locale === value}
            className="h-7 px-2 text-2xs uppercase"
            onClick={() => onLocaleChange(value)}
          >
            {value}
          </Button>
        ))}
      </div>

      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label={t("shell.toggle_theme")}
      >
        <SunIcon aria-hidden="true" className="hidden dark:block" />
        <MoonIcon aria-hidden="true" className="dark:hidden" />
      </Button>

      <Badge className={`hidden md:inline-flex ${ROLE_BADGE_TONE[role]}`}>
        {t(ROLE_LABEL_KEY[role])}
      </Badge>

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("shell.account")}
            />
          }
        >
          <Avatar className="size-7">
            <AvatarFallback>{role.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {/* Base UI 1.9.0 `Menu.GroupLabel` throws "MenuGroupContext is
              missing" outside a group, which took the whole menu down. */}
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("shell.account")}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            render={<Link to="/admin/settings" search={{ tab: "staff" }} />}
            disabled={role !== "owner" && role !== "manager"}
          >
            {t("shell.account_settings")}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              void signOut();
            }}
          >
            {t("shell.sign_out")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
        <CommandInput placeholder={t("shell.search_placeholder")} />
        <CommandList>
          <CommandEmpty>{t("shell.search_empty")}</CommandEmpty>
          <CommandGroup heading={t("shell.search_group_modules")}>
            {items.map((item) => (
              <CommandItem
                key={item.id}
                value={t(item.labelKey)}
                onSelect={() => goTo(item.path)}
              >
                {t(item.labelKey)}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </header>
  );
};
