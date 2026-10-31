import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { NoteDialog } from "../components/note-dialog";

const t = (key: string): string => key;

describe("NoteDialog", () => {
  it("will not save an empty note", async () => {
    const onSave = vi.fn();

    render(
      <NoteDialog
        open
        customerName="Nguyễn Văn An"
        t={t}
        onClose={() => {}}
        onSave={onSave}
      />,
    );

    expect(screen.getByTestId("note-dialog-save")).toBeDisabled();

    await userEvent.type(screen.getByTestId("note-dialog-body"), "  ");
    expect(screen.getByTestId("note-dialog-save")).toBeDisabled();
  });

  it("saves the trimmed note", async () => {
    const onSave = vi.fn();

    render(
      <NoteDialog
        open
        customerName="Nguyễn Văn An"
        t={t}
        onClose={() => {}}
        onSave={onSave}
      />,
    );

    await userEvent.type(screen.getByTestId("note-dialog-body"), " Gọi lại ");
    await userEvent.click(screen.getByTestId("note-dialog-save"));

    expect(onSave).toHaveBeenCalledWith("Gọi lại");
  });

  it("renders a refusal instead of closing silently", () => {
    render(
      <NoteDialog
        open
        customerName="Nguyễn Văn An"
        error="customers.error_forbidden"
        t={t}
        onClose={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByTestId("note-dialog-error")).toHaveTextContent(
      "customers.error_forbidden",
    );
  });

  it("names the customer in the description", () => {
    render(
      <NoteDialog
        open
        customerName="Nguyễn Văn An"
        t={t}
        onClose={() => {}}
        onSave={() => {}}
      />,
    );

    expect(screen.getByText(/Nguyễn Văn An/)).toBeInTheDocument();
  });
});
