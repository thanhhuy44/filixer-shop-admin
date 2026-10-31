import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AddressDialog } from "../components/address-dialog";
import { NoteTimeline } from "../components/note-timeline";

const t = (key: string): string => key;

describe("NoteTimeline", () => {
  const notes = [
    {
      id: "2d3e4f5a-6b70-4372-8495-c6d7e8f9a0b1",
      customerId: "0b1c2d3e-4f50-4172-8394-a5b6c7d8e9f0",
      staffId: null,
      staffName: null,
      body: "Gọi lại sau 18h.",
      createdAt: "2026-11-01T02:00:00.000Z",
    },
  ];

  it("keeps the composer disabled until there is a body", () => {
    render(<NoteTimeline notes={[]} locale="vi" t={t} onSubmit={vi.fn()} />);

    expect(screen.getByTestId("note-save")).toBeDisabled();
  });

  it("submits the trimmed body and clears the composer", async () => {
    const onSubmit = vi.fn();

    render(<NoteTimeline notes={[]} locale="vi" t={t} onSubmit={onSubmit} />);

    const input = screen.getByTestId("note-input");
    await userEvent.type(input, "  Khách VIP  ");
    await userEvent.click(screen.getByTestId("note-save"));

    expect(onSubmit).toHaveBeenCalledWith("Khách VIP");
    expect(input).toHaveValue("");
  });

  it("falls back to the unknown-staff label and shows the refusal", () => {
    render(
      <NoteTimeline
        notes={notes}
        locale="vi"
        error="customers.error_generic"
        t={t}
        onSubmit={vi.fn()}
      />,
    );

    expect(
      screen.getByText("customers.note_unknown_staff"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("note-error")).toHaveTextContent(
      "customers.error_generic",
    );
  });
});

describe("AddressDialog", () => {
  it("requires the two fields the procedure requires", async () => {
    const onSave = vi.fn();

    render(<AddressDialog open t={t} onClose={() => {}} onSave={onSave} />);

    expect(screen.getByTestId("address-save")).toBeDisabled();

    await userEvent.type(screen.getByTestId("address-line1"), "12 Lê Lợi");
    expect(screen.getByTestId("address-save")).toBeDisabled();

    await userEvent.type(screen.getByTestId("address-city"), "HCM");
    await userEvent.click(screen.getByTestId("address-save"));

    expect(onSave).toHaveBeenCalledWith({
      addressLine1: "12 Lê Lợi",
      city: "HCM",
      province: undefined,
      phone: undefined,
      isDefault: true,
    });
  });
});
