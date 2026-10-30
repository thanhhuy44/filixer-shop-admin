import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CollectionsFilterBar } from "../components/filter-bar";

const t = (key: string): string => key;

const baseProps = {
  query: "",
  type: "all" as const,
  status: "all" as const,
  typeCounts: { all: 7, manual: 4, smart: 3 },
  canWrite: true,
  t,
  onQueryChange: vi.fn(),
  onTypeChange: vi.fn(),
  onStatusChange: vi.fn(),
  onCreate: vi.fn(),
};

describe("CollectionsFilterBar", () => {
  it("pushes the typed query into the URL after the debounce", async () => {
    const onQueryChange = vi.fn();
    render(
      <CollectionsFilterBar {...baseProps} onQueryChange={onQueryChange} />,
    );

    await userEvent.type(screen.getByTestId("collections-search"), "ao");

    await waitFor(() => {
      expect(onQueryChange).toHaveBeenCalledWith("ao");
    });
  });

  it("shows the count per type on the tabs", () => {
    render(<CollectionsFilterBar {...baseProps} />);

    expect(screen.getByTestId("collections-type-all")).toHaveTextContent("7");
    expect(screen.getByTestId("collections-type-manual")).toHaveTextContent(
      "4",
    );
    expect(screen.getByTestId("collections-type-smart")).toHaveTextContent("3");
  });

  it("reports the chosen type", async () => {
    const onTypeChange = vi.fn();
    render(<CollectionsFilterBar {...baseProps} onTypeChange={onTypeChange} />);

    await userEvent.click(screen.getByTestId("collections-type-smart"));

    expect(onTypeChange).toHaveBeenCalledWith("smart");
  });

  it("offers create only to a role that may write", () => {
    const { unmount } = render(<CollectionsFilterBar {...baseProps} />);

    expect(screen.getByTestId("collections-create")).toBeVisible();
    unmount();

    render(<CollectionsFilterBar {...baseProps} canWrite={false} />);

    expect(screen.queryByTestId("collections-create")).toBeNull();
    expect(screen.getByTestId("collections-read-only")).toHaveTextContent(
      "collections.read_only",
    );
  });
});
