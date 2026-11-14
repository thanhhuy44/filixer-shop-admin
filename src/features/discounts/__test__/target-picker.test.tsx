import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TargetPicker } from "../components/target-picker";

/**
 * The picker reads `collections.list` / `products.list`; the client is mocked
 * here so the test asserts the interaction (tick a row → ids change) rather
 * than the network. The real procedures are covered by their own suites.
 */
vi.mock("@/orpc/client", () => ({
  orpc: {
    collections: {
      list: {
        queryOptions: () => ({
          queryKey: ["collections", "mock"],
          queryFn: () =>
            Promise.resolve({
              items: [
                { id: "col-1", title: "Mùa hè", productCount: 4 },
                { id: "col-2", title: "Đồ gia dụng", productCount: 0 },
              ],
              total: 2,
              page: 1,
              limit: 50,
              totalPages: 1,
            }),
        }),
      },
    },
    products: {
      list: {
        queryOptions: () => ({
          queryKey: ["products", "mock"],
          queryFn: () =>
            Promise.resolve({
              items: [{ id: "prod-1", title: "Áo thun", sku: "AT-001" }],
              total: 1,
              page: 1,
              limit: 50,
              totalPages: 1,
            }),
        }),
      },
    },
  },
}));

/**
 * TASK-15.16: rows come from TanStack Query through `useDeferredValue`, so a
 * deferred commit can land after Testing Library's 1 s default when four
 * workers saturate the CPU (QC saw ~2 s). Five seconds is headroom for that
 * contention — the assertions themselves are unchanged.
 */
const FIND_OPTIONS = { timeout: 5_000 } as const;

const t = (key: string): string => key;

const renderPicker = (
  props: Partial<Parameters<typeof TargetPicker>[0]> = {},
) => {
  const onChange = vi.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <TargetPicker
        open
        scope="specific_collections"
        selected={[]}
        t={t}
        onClose={vi.fn()}
        onChange={onChange}
        {...props}
      />
    </QueryClientProvider>,
  );

  return { onChange };
};

describe("TargetPicker", () => {
  it("lists the collections the procedure returns", async () => {
    renderPicker();

    expect(
      await screen.findByText("Mùa hè", {}, FIND_OPTIONS),
    ).toBeInTheDocument();
    expect(screen.getByText("Đồ gia dụng")).toBeInTheDocument();
    expect(screen.getByText("4 discounts.picker_products")).toBeInTheDocument();
  });

  it("adds a ticked row to the selection", async () => {
    const { onChange } = renderPicker();

    await userEvent.click(
      await screen.findByLabelText("Mùa hè", {}, FIND_OPTIONS),
    );

    expect(onChange).toHaveBeenCalledWith(["col-1"]);
  });

  it("removes an already selected row", async () => {
    const { onChange } = renderPicker({ selected: ["col-1"] });

    await userEvent.click(
      await screen.findByLabelText("Mùa hè", {}, FIND_OPTIONS),
    );

    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("shows the selected count and lists products for the product scope", async () => {
    renderPicker({ scope: "specific_products", selected: ["prod-1"] });

    await waitFor(() => {
      expect(screen.getByTestId("target-picker-count")).toHaveTextContent(
        "discounts.picker_selected: 1",
      );
    });
    expect(
      await screen.findByText("Áo thun", {}, FIND_OPTIONS),
    ).toBeInTheDocument();
    expect(screen.getByText("AT-001")).toBeInTheDocument();
  });
});
