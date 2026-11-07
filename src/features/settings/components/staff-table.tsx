import type { ReactNode } from "react";

import { MoreHorizontalIcon } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { SortDirection, StaffMember, StaffSortKey } from "../model";
import {
  ASSIGNABLE_ROLES,
  ROLE_LABEL_KEY,
  sortStaff,
  STATUS_TONE,
} from "../model";

/**
 * Staff table — spec §3.2: 40px rows (`h-10`), avatar + name + email, semantic
 * role/status badges, created date, actions menu. Sorting is client-side and
 * driven through `aria-sort` on the headers so it is keyboard reachable.
 */

export interface StaffTableProps {
  readonly members: readonly StaffMember[];
  readonly sortKey?: StaffSortKey;
  readonly sortDirection?: SortDirection;
  readonly t: (key: string) => string;
  readonly onSort?: (key: StaffSortKey) => void;
  readonly onChangeRole?: (
    member: StaffMember,
    role: StaffMember["role"],
  ) => void;
  readonly onRemove?: (member: StaffMember) => void;
}

const initialsOf = (name: string): string =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

export const StaffTable = ({
  members,
  sortKey = "name",
  sortDirection = "asc",
  t,
  onSort,
  onChangeRole,
  onRemove,
}: StaffTableProps): ReactNode => {
  if (members.length === 0) {
    return (
      <Empty data-testid="staff-empty">
        <EmptyHeader>
          <EmptyTitle>{t("settings.staff_empty_title")}</EmptyTitle>
          <EmptyDescription>{t("settings.staff_empty_body")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const rows = sortStaff(members, sortKey, sortDirection);

  const ariaSortFor = (
    key: StaffSortKey,
  ): "ascending" | "descending" | "none" =>
    key === sortKey
      ? sortDirection === "asc"
        ? "ascending"
        : "descending"
      : "none";

  return (
    <Table data-testid="staff-table">
      <TableHeader>
        <TableRow className="h-10">
          {(
            [
              ["name", "settings.column_member"],
              ["role", "settings.column_role"],
              ["status", "settings.column_status"],
              ["createdAt", "settings.column_created"],
            ] as const
          ).map(([key, labelKey]) => (
            <TableHead
              key={key}
              aria-sort={ariaSortFor(key)}
              className="h-10 py-0"
            >
              {onSort ? (
                <button
                  type="button"
                  onClick={() => onSort(key)}
                  className="inline-flex items-center gap-1 font-medium text-fg-secondary"
                >
                  {t(labelKey)}
                </button>
              ) : (
                t(labelKey)
              )}
            </TableHead>
          ))}
          <TableHead
            className="h-10 w-10"
            aria-label={t("settings.column_actions")}
          />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((member) => (
          <TableRow
            key={member.id}
            className="h-10"
            data-testid={`staff-row-${member.id}`}
          >
            <TableCell className="h-10 py-0">
              <div className="flex min-w-0 items-center gap-2">
                <Avatar className="size-6">
                  <AvatarFallback>{initialsOf(member.name)}</AvatarFallback>
                </Avatar>
                <span className="truncate text-sm font-medium">
                  {member.name}
                </span>
                <span className="truncate text-xs text-fg-secondary">
                  {member.email}
                </span>
              </div>
            </TableCell>
            <TableCell className="h-10 py-0">
              <Badge variant="secondary">
                {t(ROLE_LABEL_KEY[member.role])}
              </Badge>
            </TableCell>
            <TableCell className="h-10 py-0">
              <Badge className={STATUS_TONE[member.status]}>
                {t(`settings.status.${member.status}`)}
              </Badge>
            </TableCell>
            <TableCell className="h-10 py-0 text-xs text-fg-secondary">
              {member.createdAt}
            </TableCell>
            <TableCell className="h-10 py-0">
              {onChangeRole || onRemove ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("settings.actions_for")}
                      />
                    }
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {/* The label only renders inside a group: Base UI 1.9.0
                        `Menu.GroupLabel` throws "MenuGroupContext is missing"
                        otherwise, which closed the menu before it opened. */}
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>
                        {t("settings.change_role")}
                      </DropdownMenuLabel>
                      {ASSIGNABLE_ROLES.map((role) => (
                        <DropdownMenuItem
                          key={role}
                          onClick={() => onChangeRole?.(member, role)}
                        >
                          {t(ROLE_LABEL_KEY[role])}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onRemove?.(member)}>
                      {t("settings.remove_member")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
