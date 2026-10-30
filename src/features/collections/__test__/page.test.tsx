import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";

import { CollectionsPage } from "../index";
import type { Collection } from "../model";

const COLLECTION: Collection = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Áo thun mùa hè",
  slug: "ao-thun-mua-he",
  type: "manual",
  isPublished: true,
  productCount: 24,
  updatedAt: "2026-10-29T10:00:00.000Z",
};

const renderPage = (
  overrides: Partial<Parameters<typeof CollectionsPage>[0]> = {},
): ReturnType<typeof render> =>
  render(
    <LocaleProvider initialLocale="en">
      <CollectionsPage
        collections={[COLLECTION]}
        query=""
        type="all"
        status="all"
        canWrite
        onQueryChange={vi.fn()}
        onTypeChange={vi.fn()}
        onStatusChange={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onRemove={vi.fn()}
        {...overrides}
      />
    </LocaleProvider>,
  );

describe("CollectionsPage", () => {
  it("renders the screen header, filters and the row", () => {
    renderPage();

    expect(screen.getByTestId("collections-page")).toBeInTheDocument();
    expect(screen.getByText("Collections")).toBeVisible();
    expect(screen.getByTestId("collections-search")).toBeVisible();
    expect(screen.getByTestId(`collection-row-${COLLECTION.id}`)).toBeVisible();
  });

  it("removes a collection only after both confirmation steps", async () => {
    const onRemove = vi.fn();
    const user = userEvent.setup();

    renderPage({ onRemove });

    // Opened with the keyboard: Base UI's trigger listens on pointerdown, which
    // jsdom's synthetic click does not produce, and keyboard operability is the
    // path we must keep working anyway (WCAG 2.1 AA).
    const trigger = screen.getByTestId(`collection-actions-${COLLECTION.id}`);
    trigger.focus();
    await user.keyboard("{Enter}");
    await user.click(
      await screen.findByTestId(`collection-delete-${COLLECTION.id}`),
    );

    const dialog = await screen.findByTestId("destructive-confirm");

    expect(dialog).toHaveAttribute("data-step", "1");
    expect(onRemove).not.toHaveBeenCalled();

    await user.click(within(dialog).getByText("Continue"));

    expect(await screen.findByTestId("destructive-confirm")).toHaveAttribute(
      "data-step",
      "2",
    );
    expect(onRemove).not.toHaveBeenCalled();

    await user.click(
      within(screen.getByTestId("destructive-confirm")).getByText(
        "Delete collection",
      ),
    );

    expect(onRemove).toHaveBeenCalledWith(COLLECTION.id);
  });

  it("keeps the row read-only for a role without collections:write", () => {
    renderPage({ canWrite: false });

    expect(
      screen.queryByTestId(`collection-actions-${COLLECTION.id}`),
    ).toBeNull();
    expect(screen.queryByTestId("collections-create")).toBeNull();
  });

  it("clears every filter from the no-match state", async () => {
    const onQueryChange = vi.fn();
    const onTypeChange = vi.fn();
    const onStatusChange = vi.fn();
    const user = userEvent.setup();

    renderPage({
      collections: [],
      query: "zzz",
      onQueryChange,
      onTypeChange,
      onStatusChange,
    });

    await user.click(screen.getByTestId("collections-clear-filters"));

    expect(onQueryChange).toHaveBeenCalledWith("");
    expect(onTypeChange).toHaveBeenCalledWith("all");
    expect(onStatusChange).toHaveBeenCalledWith("all");
  });
});
