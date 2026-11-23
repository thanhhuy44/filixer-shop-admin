import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";
import { translate } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE } from "@/i18n/locale";

import { BatchActions } from "../batch-actions";
import { ProductsProvider } from "../context";
import { FilterBar } from "../filter";
import { ProductsPage } from "../index";
import { ProductList } from "../list";
import type { Product } from "../model";
import {
  countByStatus,
  filterProducts,
  formatPriceRange,
  isLowStock,
  toggleAll,
  toggleSelection,
} from "../model";

const t = (key: string): string => key;

/** The page renders real locale copy, so button names come from the dictionary. */
const label = (key: string): string => translate(DEFAULT_LOCALE, key);

const PRODUCTS: readonly Product[] = [
  {
    id: "p1",
    title: "Áo thun cotton",
    sku: "AT-001",
    status: "active",
    inventory: 42,
    priceMin: 150000,
    priceMax: 350000,
    category: "Apparel",
    updatedAt: "2026-10-20",
  },
  {
    id: "p2",
    title: "Túi tote",
    sku: "TT-002",
    status: "draft",
    inventory: 3,
    priceMin: 90000,
    priceMax: 90000,
    category: "Bags",
    updatedAt: "2026-10-18",
  },
];

describe("product list model", () => {
  it("formats a price range and a collapsed single price", () => {
    expect(formatPriceRange(150000, 350000)).toBe("150.000 ₫ - 350.000 ₫");
    expect(formatPriceRange(90000, 90000)).toBe("90.000 ₫");
  });

  it("filters by status and by title/SKU query", () => {
    expect(filterProducts(PRODUCTS, "active", "")).toHaveLength(1);
    expect(filterProducts(PRODUCTS, "all", "tt-002")).toEqual([PRODUCTS[1]]);
    expect(filterProducts(PRODUCTS, "archived", "")).toHaveLength(0);
  });

  it("counts rows per status tab", () => {
    expect(countByStatus(PRODUCTS)).toEqual({
      all: 2,
      active: 1,
      draft: 1,
      archived: 0,
    });
  });

  it("toggles single rows and the whole visible page", () => {
    expect(toggleSelection([], "p1")).toEqual(["p1"]);
    expect(toggleSelection(["p1"], "p1")).toEqual([]);
    expect(toggleAll([], ["p1", "p2"])).toEqual(["p1", "p2"]);
    expect(toggleAll(["p1", "p2"], ["p1", "p2"])).toEqual([]);
  });

  it("flags stock at or under the low threshold", () => {
    expect(isLowStock(3)).toBe(true);
    expect(isLowStock(5)).toBe(true);
    expect(isLowStock(6)).toBe(false);
  });
});

describe("ProductList", () => {
  it("renders 40px single-line rows with mono SKUs and prices", () => {
    render(
      <ProductList
        products={PRODUCTS}
        selection={[]}
        t={t}
        onToggle={() => {}}
        onToggleAll={() => {}}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    const rows = within(screen.getByTestId("product-list")).getAllByRole("row");

    expect(rows).toHaveLength(3);

    for (const row of rows.slice(1)) {
      expect(row).toHaveClass("h-10");
      for (const cell of within(row).getAllByRole("cell")) {
        expect(cell).toHaveClass("py-0");
      }
    }

    expect(screen.getByText("AT-001")).toHaveClass("font-mono");
    expect(screen.getByText("150.000 ₫ - 350.000 ₫")).toHaveClass("font-mono");
  });

  it("warns about low stock in the inventory column", () => {
    render(
      <ProductList
        products={PRODUCTS}
        selection={[]}
        t={t}
        onToggle={() => {}}
        onToggleAll={() => {}}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    const towCell = within(screen.getAllByRole("row")[2]).getAllByRole(
      "cell",
    )[3];

    expect(towCell).toHaveClass("text-warning");
    expect(within(towCell).getByText("products.low_stock")).toBeInTheDocument();
  });

  it("renders a 5-row skeleton instead of the table while loading", () => {
    render(
      <ProductList
        products={[]}
        selection={[]}
        loading
        t={t}
        onToggle={() => {}}
        onToggleAll={() => {}}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
      />,
    );

    const skeleton = screen.getByTestId("product-list-skeleton");

    expect(skeleton.children).toHaveLength(5);
    expect(screen.queryByTestId("product-list")).not.toBeInTheDocument();
  });

  it("shows the empty state with a create CTA", () => {
    render(
      <ProductList
        products={[]}
        selection={[]}
        t={t}
        onToggle={() => {}}
        onToggleAll={() => {}}
        onEdit={() => {}}
        onArchive={() => {}}
        onDelete={() => {}}
        onCreate={() => {}}
      />,
    );

    expect(screen.getByTestId("product-list-empty")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "products.empty_cta" }),
    ).toBeInTheDocument();
  });
});

describe("FilterBar", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces the search input before pushing it to the URL", async () => {
    vi.useFakeTimers();
    const onQueryChange = vi.fn();

    render(
      <FilterBar
        query=""
        status="all"
        counts={{ all: 0, active: 0, draft: 0, archived: 0 }}
        categories={["Apparel"]}
        t={t}
        onQueryChange={onQueryChange}
        onStatusChange={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("products.search_label"), {
      target: { value: "ao" },
    });
    expect(onQueryChange).not.toHaveBeenCalled();

    vi.advanceTimersByTime(250);
    expect(onQueryChange).toHaveBeenCalledWith("ao");
  });

  it('says "all categories" instead of naming the first one', () => {
    render(
      <FilterBar
        query=""
        status="all"
        counts={{ all: 0, active: 0, draft: 0, archived: 0 }}
        categories={["Apparel", "Homeware"]}
        t={t}
        onQueryChange={() => {}}
        onStatusChange={() => {}}
      />,
    );

    // `defaultValue={categories[0]}` made the trigger read "Apparel" on first
    // paint while every product was listed - a filter label for a filter that
    // was never applied. It also made the select uncontrolled with a
    // data-dependent default, which Base UI warns about when the categories
    // load after mount.
    const trigger = screen.getByLabelText("products.category");
    expect(trigger).toHaveTextContent("products.category_all");
    expect(trigger).not.toHaveTextContent("Apparel");
  });

  it("binds the status tabs to the filter", async () => {
    const onStatusChange = vi.fn();

    render(
      <FilterBar
        query=""
        status="all"
        counts={{ all: 2, active: 1, draft: 1, archived: 0 }}
        categories={["Apparel"]}
        t={t}
        onQueryChange={() => {}}
        onStatusChange={onStatusChange}
      />,
    );

    await userEvent.click(
      screen.getByRole("tab", { name: "products.status_filter.draft (1)" }),
    );

    expect(onStatusChange).toHaveBeenCalledWith("draft");
  });
});

describe("batch actions", () => {
  it("stays hidden with no selection", () => {
    render(
      <BatchActions
        count={0}
        t={t}
        onArchive={() => {}}
        onDelete={() => {}}
        onClear={() => {}}
      />,
    );

    expect(screen.queryByTestId("batch-actions")).not.toBeInTheDocument();
  });

  it("shows the selection count as a polite status", () => {
    render(
      <BatchActions
        count={2}
        t={t}
        onArchive={() => {}}
        onDelete={() => {}}
        onClear={() => {}}
      />,
    );

    expect(screen.getByTestId("batch-actions")).toBeInTheDocument();
    expect(screen.getByTestId("batch-actions")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });
});

describe("ProductsPage", () => {
  const renderPage = (): void => {
    render(
      <LocaleProvider>
        <ProductsProvider initialProducts={PRODUCTS} status="all" query="">
          <ProductsPage
            query=""
            status="all"
            onQueryChange={() => {}}
            onStatusChange={() => {}}
            onEdit={() => {}}
            onArchive={() => {}}
            onDelete={() => {}}
          />
        </ProductsProvider>
      </LocaleProvider>,
    );
  };

  it("renders the filter bar and the injected rows", () => {
    renderPage();

    expect(screen.getByTestId("filter-bar")).toBeInTheDocument();
    expect(screen.getByTestId("product-list")).toBeInTheDocument();
    expect(screen.getByText("Áo thun cotton")).toBeInTheDocument();
  });

  it("names the screen with exactly one h1 (TASK-15.11)", () => {
    renderPage();

    const headings = screen.getAllByRole("heading", { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(label("products.title"));
  });

  it("selects a row and deletes it only after the second confirm step", async () => {
    renderPage();

    await userEvent.click(screen.getAllByRole("checkbox")[1]);
    expect(await screen.findByTestId("batch-actions")).toBeInTheDocument();

    await userEvent.click(
      within(screen.getByTestId("batch-actions")).getByRole("button", {
        name: label("products.bulk_delete"),
      }),
    );

    const confirm = screen.getByTestId("destructive-confirm");

    expect(confirm).toHaveAttribute("data-step", "1");
    expect(screen.getByText("Áo thun cotton")).toBeInTheDocument();

    await userEvent.click(
      within(confirm).getByRole("button", {
        name: label("settings.confirm_continue"),
      }),
    );
    await userEvent.click(
      within(screen.getByTestId("destructive-confirm")).getByRole("button", {
        name: label("products.bulk_delete"),
      }),
    );

    expect(screen.queryByText("Áo thun cotton")).not.toBeInTheDocument();
    expect(screen.getByText("Túi tote")).toBeInTheDocument();
  });
});

describe("ProductList row menu", () => {
  it("runs the row action on a real click", async () => {
    const onEdit = vi.fn();
    const onArchive = vi.fn();

    render(
      <ProductList
        products={PRODUCTS}
        selection={[]}
        t={t}
        onToggle={() => {}}
        onToggleAll={() => {}}
        onEdit={onEdit}
        onArchive={onArchive}
        onDelete={() => {}}
      />,
    );

    const row = screen.getByText("AT-001").closest("tr");
    await userEvent.click(
      within(row as HTMLElement).getByLabelText("products.actions_for"),
    );
    // Base UI 1.9.0 `Menu.Item` only fires `onClick`; `onSelect` is not a prop
    // of it (node_modules/@base-ui/react/menu/item/MenuItem.d.ts), which is how
    // these menus were dead before this fix.
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("products.action_archive"));

    expect(onArchive).toHaveBeenCalledWith(
      expect.objectContaining({ sku: "AT-001" }),
    );

    // Edit is back in the menu now that `/admin/products/$productId` exists.
    await userEvent.click(
      within(row as HTMLElement).getByLabelText("products.actions_for"),
    );
    const editMenu = await screen.findByRole("menu");
    await userEvent.click(within(editMenu).getByText("products.action_edit"));

    expect(onEdit).toHaveBeenCalledWith(
      expect.objectContaining({ sku: "AT-001" }),
    );
  });
});
