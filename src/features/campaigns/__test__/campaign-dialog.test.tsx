import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CampaignDialog } from "../components/campaign-dialog";
import type { CampaignDialogProps } from "../components/campaign-dialog";
import type { CampaignFormValues } from "../schema";

const t = (key: string): string => key;

const initial: CampaignFormValues = {
  title: "Flash sale",
  description: "Autumn push",
  status: "active",
  utmCampaign: "flash_sale",
  budget: "5000000",
  startsAt: "2026-11-01T09:00",
  endsAt: "2026-11-12T23:59",
};

/**
 * Dialog content renders in a portal, and each test opens its own, so every
 * query is scoped to the dialog this test just mounted — otherwise a previous
 * test's input answers for this one.
 */
const renderDialog = (
  overrides: Partial<CampaignDialogProps> = {},
): ReturnType<typeof within> => {
  render(
    <CampaignDialog
      open
      onOpenChange={() => {}}
      mode="edit"
      t={t}
      initial={initial}
      formKey="c1"
      detailState="ready"
      onRetryDetail={() => {}}
      utmLocked={false}
      onSubmit={() => {}}
      {...overrides}
    />,
  );

  const dialogs = screen.getAllByTestId("campaign-dialog");

  return within(dialogs[dialogs.length - 1]);
};

describe("CampaignDialog", () => {
  it("never shows an empty form while the campaign detail is loading", () => {
    // An empty form looks exactly like "this campaign has no description", and
    // saving it would wipe the real values.
    const dialog = renderDialog({ detailState: "loading", initial: null });

    expect(dialog.getByTestId("campaign-dialog-loading")).toBeTruthy();
    expect(dialog.queryByLabelText("campaigns.form.title")).toBeNull();
  });

  it("shows an error with a retry instead of the form when the detail failed", () => {
    const onRetryDetail = vi.fn();
    const dialog = renderDialog({
      detailState: "error",
      detailError: "boom",
      initial: null,
      onRetryDetail,
    });

    expect(dialog.getByTestId("campaign-dialog-error")).toHaveTextContent(
      "boom",
    );
    expect(dialog.queryByLabelText("campaigns.form.title")).toBeNull();

    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.dialog.retry" }),
    );
    expect(onRetryDetail).toHaveBeenCalledTimes(1);
  });

  it("locks the UTM tag once the server attributed orders", () => {
    const dialog = renderDialog({ utmLocked: true });

    const utm = dialog.getByLabelText("campaigns.form.utm");

    expect(utm.hasAttribute("disabled")).toBe(true);
    expect(dialog.getByText("campaigns.form.utm_locked")).toBeTruthy();
  });

  it("keeps the UTM tag editable when no order was attributed", () => {
    const dialog = renderDialog({ utmLocked: false });

    expect(
      dialog.getByLabelText("campaigns.form.utm").hasAttribute("disabled"),
    ).toBe(false);
    expect(dialog.getByText("campaigns.form.utm_helper")).toBeTruthy();
  });

  it("blocks a save whose end precedes the start", async () => {
    const onSubmit = vi.fn();
    const dialog = renderDialog({ onSubmit });

    fireEvent.change(dialog.getByLabelText("campaigns.form.ends_at"), {
      target: { value: "2026-10-31T09:00" },
    });
    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.form.save" }),
    );

    expect(
      await dialog.findByText("campaigns.form.invalid_range"),
    ).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the typed values when the form is valid", async () => {
    const onSubmit = vi.fn();
    const dialog = renderDialog({ onSubmit });

    fireEvent.change(dialog.getByLabelText("campaigns.form.title"), {
      target: { value: "Winter push" },
    });
    fireEvent.click(
      dialog.getByRole("button", { name: "campaigns.form.save" }),
    );

    // react-hook-form passes the submit event as a second argument, so the
    // assertion reads the values out of the first one.
    await waitFor(() => {
      expect(onSubmit.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ title: "Winter push" }),
      );
    });
  });
});
