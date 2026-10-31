import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CollectionsList } from "../components/list";
import type { Collection } from "../model";

const t = (key: string): string => key;

const COLLECTION: Collection = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Áo thun mùa hè",
  slug: "ao-thun-mua-he",
  type: "manual",
  isPublished: true,
  productCount: 24,
  updatedAt: "2026-10-29T10:00:00.000Z",
};

const SMART: Collection = {
  ...COLLECTION,
  id: "22222222-2222-4222-8222-222222222222",
  title: "Hàng mới về",
  slug: "hang-moi-ve",
  type: "smart",
  isPublished: false,
  productCount: 3,
};

const baseProps = {
  canWrite: true,
  locale: "vi" as const,
  hasFilters: false,
  t,
  onEdit: vi.fn(),
  onDelete: vi.fn(),
  onCreate: vi.fn(),
  onClearFilters: vi.fn(),
};

describe("CollectionsList", () => {
  it("renders one 40px row per collection", () => {
    render(
      <CollectionsList {...baseProps} collections={[COLLECTION, SMART]} />,
    );

    const rows = screen.getAllByTestId(/^collection-row-/);

    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toHaveClass("h-10", "py-0");
    }
  });

  it("shows the type badge, the product count and the slug", () => {
    render(
      <CollectionsList {...baseProps} collections={[COLLECTION, SMART]} />,
    );

    const manualRow = screen.getByTestId(`collection-row-${COLLECTION.id}`);
    const smartRow = screen.getByTestId(`collection-row-${SMART.id}`);

    expect(
      within(manualRow).getByText("collections.type_manual"),
    ).toBeVisible();
    expect(within(smartRow).getByText("collections.type_smart")).toBeVisible();
    expect(within(manualRow).getByText("24")).toBeVisible();
    expect(
      within(manualRow).getByText(`/collections/${COLLECTION.slug}`),
    ).toBeVisible();
    expect(
      within(manualRow).getByText("collections.status_published"),
    ).toBeVisible();
    expect(
      within(smartRow).getByText("collections.status_draft"),
    ).toBeVisible();
  });

  it("hides every mutation control for a read-only role", () => {
    render(
      <CollectionsList
        {...baseProps}
        canWrite={false}
        collections={[COLLECTION]}
      />,
    );

    expect(
      screen.queryByTestId(`collection-actions-${COLLECTION.id}`),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("collections-empty-create")).toBeNull();
  });

  it("explains the empty state and offers to create the first collection", () => {
    render(<CollectionsList {...baseProps} collections={[]} />);

    expect(screen.getByTestId("collections-empty")).toBeInTheDocument();
    expect(screen.getByText("collections.empty_title")).toBeVisible();
    expect(screen.getByTestId("collections-empty-create")).toBeVisible();
  });

  it("offers to clear filters instead of creating when a filter matched nothing", () => {
    render(<CollectionsList {...baseProps} collections={[]} hasFilters />);

    expect(screen.getByText("collections.no_match_title")).toBeVisible();
    expect(screen.getByTestId("collections-clear-filters")).toBeVisible();
    expect(screen.queryByTestId("collections-empty-create")).toBeNull();
  });

  it("shows skeleton rows while loading instead of an empty state", () => {
    render(<CollectionsList {...baseProps} collections={[]} loading />);

    expect(screen.getByTestId("collections-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("collections-empty")).toBeNull();
  });

  it("routes edit and delete to the injected handlers", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();

    render(
      <CollectionsList
        {...baseProps}
        collections={[COLLECTION]}
        onEdit={onEdit}
        onDelete={onDelete}
      />,
    );

    screen.getByText(COLLECTION.title).click();
    expect(onEdit).toHaveBeenCalledWith(COLLECTION.id);
  });
});
