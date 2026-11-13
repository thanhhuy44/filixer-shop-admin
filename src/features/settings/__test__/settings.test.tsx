import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DestructiveConfirm } from "@/components/destructive-confirm";
import { StaffProvider } from "@/features/shell/context";
import { LocaleProvider } from "@/i18n/context";
import { translate } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { getRolePermissions } from "@/orpc/rbac";
import type { StaffRole } from "@/orpc/rbac";
import type { PaymentMethodOutput } from "@/orpc/schema/payment";

import { InviteDialog } from "../components/invite-dialog";
import { StaffTable } from "../components/staff-table";
import { SettingsProvider } from "../context";
import { SettingsPage } from "../index";
import type { StaffMember } from "../model";
import {
  paymentMethodsQueryKey,
  shippingRatesQueryKey,
  shippingZonesQueryKey,
  taxRatesQueryKey,
} from "../query";
import type { SettingsSearch } from "../schema";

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
  it("renders one h-10 (40px) single-line row per member", () => {
    render(<StaffTable members={MEMBERS} t={t} />);

    const rows = within(screen.getByTestId("staff-table")).getAllByRole("row");

    expect(rows).toHaveLength(3);

    // Body rows: h-10 (2.5rem = 40px) with py-0 cells, so content cannot push
    // them taller; the name cell is one 20px line (text-sm) + avatar size-6.
    for (const row of rows.slice(1)) {
      expect(row).toHaveClass("h-10");

      for (const cell of within(row).getAllByRole("cell")) {
        expect(cell).toHaveClass("py-0");
      }
    }

    const nameCell = within(rows[1]).getAllByRole("cell")[0];

    expect(within(nameCell).queryAllByRole("paragraph")).toHaveLength(0);
    expect(nameCell.querySelector(".size-6")).not.toBeNull();
    expect(within(nameCell).getByText("An Nguyen")).toHaveClass("text-sm");
    expect(within(nameCell).getByText("an@example.com")).toHaveClass("text-xs");
  });

  it("shows role and status badges per row", () => {
    render(<StaffTable members={MEMBERS} t={t} />);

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

const PAYMENT_METHOD: PaymentMethodOutput = {
  id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
  provider: "vnpay",
  title: "VNPay",
  description: null,
  isEnabled: false,
  settingsJson: { tmnCode: "FILIXER01", isSandbox: true },
  updatedAt: "2026-11-01T00:00:00.000Z",
};

describe("SettingsPage", () => {
  // The Phase 8 tabs read four server lists. Seeding them empty with
  // `staleTime: Infinity` keeps this a page test: no fetch, no retry, and the
  // tables render their honest empty state.
  const renderPage = ({
    role = "owner",
    tab = "staff",
    paymentMethods = [],
  }: {
    role?: StaffRole;
    tab?: SettingsSearch["tab"];
    paymentMethods?: readonly PaymentMethodOutput[];
  } = {}): void => {
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    });

    client.setQueryData(shippingZonesQueryKey(), []);
    client.setQueryData(shippingRatesQueryKey(), []);
    client.setQueryData(taxRatesQueryKey(), []);
    client.setQueryData(paymentMethodsQueryKey(), [...paymentMethods]);

    render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <StaffProvider
            value={{
              role,
              permissions: getRolePermissions(role),
              isStub: true,
            }}
          >
            <SettingsProvider initialMembers={MEMBERS}>
              <SettingsPage search={{ tab }} onTabChange={() => {}} />
            </SettingsProvider>
          </StaffProvider>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  };

  it("renders the six sub-tabs and the staff tab body", () => {
    renderPage();

    expect(screen.getByTestId("settings-page")).toBeInTheDocument();
    for (const key of [
      "settings.tab_general",
      "settings.tab_locations",
      "settings.tab_shipping",
      "settings.tab_tax",
      "settings.tab_payments",
      "settings.tab_staff",
    ]) {
      expect(screen.getByRole("tab", { name: label(key) })).toBeInTheDocument();
    }
    expect(screen.getByTestId("staff-table")).toBeInTheDocument();
  });

  it("keeps the six-tab strip inside its parent and scrollable (TASK-15.12)", () => {
    renderPage();

    const list = screen.getByRole("tablist");

    // jsdom does not lay out, so the measurable part here is the wiring: the
    // strip is capped at its parent, scrolls inside itself and starts at the
    // first tab (centered overflow would put the first tabs out of reach).
    expect(list).toHaveClass("max-w-full", "justify-start", "overflow-x-auto");
    expect(within(list).getAllByRole("tab")).toHaveLength(6);
  });

  it("offers the payment form read-only to a manager (TASK-15.10)", () => {
    renderPage({
      role: "manager",
      tab: "payments",
      paymentMethods: [PAYMENT_METHOD],
    });

    expect(screen.getByTestId("payments-readonly-note")).toBeInTheDocument();
    expect(screen.getByTestId("payment-save-vnpay")).toBeDisabled();
    expect(screen.getByTestId("payment-title-vnpay")).toBeDisabled();
  });

  it("keeps the payment form editable for the owner", () => {
    renderPage({
      role: "owner",
      tab: "payments",
      paymentMethods: [PAYMENT_METHOD],
    });

    expect(
      screen.queryByTestId("payments-readonly-note"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("payment-save-vnpay")).toBeEnabled();
    expect(screen.getByTestId("payment-title-vnpay")).toBeEnabled();
  });

  it("names the screen with exactly one h1 (TASK-15.11)", () => {
    renderPage();

    const headings = screen.getAllByRole("heading", { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(label("settings.title"));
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

describe("StaffTable row menu", () => {
  it("changes the role on a real click", async () => {
    const onChangeRole = vi.fn();

    render(<StaffTable members={MEMBERS} t={t} onChangeRole={onChangeRole} />);

    // Scoped to the member's own row: the table sorts, so "first row" is not
    // "first fixture entry".
    const row = screen.getByText("Linh Tran").closest("tr");
    await userEvent.click(
      within(row as HTMLElement).getByLabelText("settings.actions_for"),
    );
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("shell.role.fulfillment"));

    expect(onChangeRole).toHaveBeenCalledWith(MEMBERS[0], "fulfillment");
  });

  it("asks to remove the member on a real click", async () => {
    const onRemove = vi.fn();

    render(<StaffTable members={MEMBERS} t={t} onRemove={onRemove} />);

    const row = screen.getByText("Linh Tran").closest("tr");
    await userEvent.click(
      within(row as HTMLElement).getByLabelText("settings.actions_for"),
    );
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("settings.remove_member"));

    expect(onRemove).toHaveBeenCalledWith(MEMBERS[0]);
  });
});
