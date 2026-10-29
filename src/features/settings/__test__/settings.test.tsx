import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";
import { translate } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE } from "@/i18n/locale";

import { DestructiveConfirm } from "../components/destructive-confirm";
import { InviteDialog } from "../components/invite-dialog";
import { StaffTable } from "../components/staff-table";
import { StoreForm } from "../components/store-form";
import { SettingsProvider } from "../context";
import { SettingsPage } from "../index";
import type { StaffMember } from "../model";

const t = (key: string): string => key;

/** The page renders real copy from the active locale, not raw keys. */
const label = (key: string): string => translate(DEFAULT_LOCALE, key);

const MEMBERS: readonly StaffMember[] = [
  {
    id: "staff-linh",
    name: "Linh Tran",
    email: "linh@example.com",
    role: "manager",
    status: "active",
    createdAt: "2026-10-01",
  },
  {
    id: "staff-an",
    name: "An Nguyen",
    email: "an@example.com",
    role: "fulfillment",
    status: "invited",
    createdAt: "2026-10-20",
  },
];

describe("StaffTable", () => {
  it("renders a 40px row per member with role and status badges", () => {
    render(<StaffTable members={MEMBERS} t={t} />);

    const rows = within(screen.getByTestId("staff-table")).getAllByRole("row");

    expect(rows).toHaveLength(3);
    expect(screen.getByText("Linh Tran")).toBeInTheDocument();
    expect(screen.getByText("settings.status.active")).toBeInTheDocument();
    expect(screen.getByText("shell.role.manager")).toBeInTheDocument();
    expect(screen.getByText("settings.status.invited")).toBeInTheDocument();
  });

  it("sorts rows and exposes the direction through aria-sort", () => {
    const { rerender } = render(
      <StaffTable members={MEMBERS} sortKey="name" sortDirection="asc" t={t} />,
    );

    const firstCell = (): string =>
      screen.getAllByRole("row")[1].textContent || "";

    expect(firstCell()).toContain("An Nguyen");

    rerender(
      <StaffTable
        members={MEMBERS}
        sortKey="name"
        sortDirection="desc"
        t={t}
      />,
    );

    expect(firstCell()).toContain("Linh Tran");
    expect(
      screen.getByRole("columnheader", { name: "settings.column_member" }),
    ).toHaveAttribute("aria-sort", "descending");
  });

  it("asks to sort when a header is activated", async () => {
    const onSort = vi.fn();
    render(<StaffTable members={MEMBERS} t={t} onSort={onSort} />);

    await userEvent.click(
      screen.getByRole("button", { name: "settings.column_status" }),
    );

    expect(onSort).toHaveBeenCalledWith("status");
  });

  it("shows the empty state instead of an empty table", () => {
    render(<StaffTable members={[]} t={t} />);

    expect(screen.getByTestId("staff-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("staff-table")).not.toBeInTheDocument();
  });
});

describe("InviteDialog", () => {
  it("rejects an invalid email without calling onInvite", async () => {
    const onInvite = vi.fn();
    render(
      <InviteDialog open onOpenChange={() => {}} t={t} onInvite={onInvite} />,
    );

    await userEvent.type(
      screen.getByLabelText("settings.invite_email"),
      "nope",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "settings.invite_submit" }),
    );

    expect(onInvite).not.toHaveBeenCalled();
    expect(
      await screen.findByText("settings.invite_email_invalid"),
    ).toBeInTheDocument();
  });

  it("submits the email and the chosen role", async () => {
    const onInvite = vi.fn();
    render(
      <InviteDialog open onOpenChange={() => {}} t={t} onInvite={onInvite} />,
    );

    await userEvent.type(
      screen.getByLabelText("settings.invite_email"),
      "moi@example.com",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "settings.invite_submit" }),
    );

    expect(onInvite).toHaveBeenCalledWith({
      email: "moi@example.com",
      role: "fulfillment",
    });
  });
});

describe("DestructiveConfirm", () => {
  it("only calls onConfirm after the second step", async () => {
    const onConfirm = vi.fn();
    render(
      <DestructiveConfirm
        open
        onOpenChange={() => {}}
        title="settings.remove_title"
        body="settings.remove_body"
        confirmLabel="settings.remove_member"
        t={t}
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByTestId("destructive-confirm");

    expect(dialog).toHaveAttribute("data-step", "1");

    await userEvent.click(
      within(dialog).getByRole("button", { name: "settings.confirm_continue" }),
    );

    expect(screen.getByTestId("destructive-confirm")).toHaveAttribute(
      "data-step",
      "2",
    );
    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole("button", { name: "settings.remove_member" }),
    );

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe("SettingsPage", () => {
  const renderPage = (): void => {
    render(
      <LocaleProvider>
        <SettingsProvider initialMembers={MEMBERS}>
          <SettingsPage />
        </SettingsProvider>
      </LocaleProvider>,
    );
  };

  it("renders the five sub-tabs and the staff tab body", () => {
    renderPage();

    expect(screen.getByTestId("settings-page")).toBeInTheDocument();
    for (const key of [
      "settings.tab_general",
      "settings.tab_locations",
      "settings.tab_shipping",
      "settings.tab_payments",
      "settings.tab_staff",
    ]) {
      expect(screen.getByRole("tab", { name: label(key) })).toBeInTheDocument();
    }
    expect(screen.getByTestId("staff-table")).toBeInTheDocument();
  });

  it("adds an invited member through the dialog", async () => {
    renderPage();

    await userEvent.click(
      screen.getByRole("button", { name: label("settings.invite_member") }),
    );
    await userEvent.type(
      screen.getByLabelText(label("settings.invite_email")),
      "new@example.com",
    );
    await userEvent.click(
      screen.getByRole("button", { name: label("settings.invite_submit") }),
    );

    expect(await screen.findByText("new@example.com")).toBeInTheDocument();
  });
});

describe("StoreForm", () => {
  it("blocks submission while the store name is too short", async () => {
    const onSubmit = vi.fn();
    render(<StoreForm t={t} onSubmit={onSubmit} />);

    await userEvent.click(
      screen.getByRole("button", { name: "settings.store_save" }),
    );

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      await screen.findByText("settings.store_name_invalid"),
    ).toBeInTheDocument();
  });

  it("rejects a malformed contact email", async () => {
    const onSubmit = vi.fn();
    render(<StoreForm t={t} onSubmit={onSubmit} />);

    await userEvent.type(
      screen.getByLabelText("settings.store_name"),
      "Filixer",
    );
    await userEvent.type(
      screen.getByLabelText("settings.store_email"),
      "not-an-email",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "settings.store_save" }),
    );

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      await screen.findByText("settings.store_email_invalid"),
    ).toBeInTheDocument();
  });

  it("submits the schema-shaped payload and keeps the defaults", async () => {
    const onSubmit = vi.fn();
    render(<StoreForm t={t} onSubmit={onSubmit} />);

    await userEvent.type(
      screen.getByLabelText("settings.store_name"),
      "Filixer",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "settings.store_save" }),
    );

    expect(onSubmit).toHaveBeenCalledWith({
      name: "Filixer",
      contactEmail: "",
      currency: "VND",
      locale: "vi-VN",
      timezone: "Asia/Ho_Chi_Minh",
      weightUnit: "kg",
      dimensionUnit: "cm",
    });
  });
});
