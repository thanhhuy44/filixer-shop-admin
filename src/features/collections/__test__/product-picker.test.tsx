import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ProductPicker } from "../components/product-picker";
import type { PickerProduct } from "../components/product-picker";

const t = (key: string): string => key;

const PRODUCT: PickerProduct = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Áo thun cotton",
  sku: "AT-001",
  priceMin: 150000,
};

const OTHER: PickerProduct = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Quần jeans",
  sku: "QJ-002",
  priceMin: 350000,
};

const baseProps = {
  open: true,
  onOpenChange: vi.fn(),
  t,
  query: "",
  onQueryChange: vi.fn(),
  products: [PRODUCT, OTHER],
  selected: [] as readonly string[],
  alreadyAdded: [] as readonly string[],
  onToggle: vi.fn(),
  onConfirm: vi.fn(),
};

describe("ProductPicker", () => {
  it("lists products with their SKU and price", () => {
    render(<ProductPicker {...baseProps} />);

    expect(screen.getByTestId("product-picker")).toBeInTheDocument();
    expect(screen.getByText(PRODUCT.title)).toBeVisible();
    expect(screen.getByText(PRODUCT.sku)).toBeVisible();
    expect(screen.getByText("150.000 ₫")).toBeVisible();
  });

  it("reports a toggle without owning the selection", async () => {
    const onToggle = vi.fn();

    render(<ProductPicker {...baseProps} onToggle={onToggle} />);

    await userEvent.click(screen.getByTestId(`picker-toggle-${PRODUCT.id}`));

    expect(onToggle).toHaveBeenCalledWith(PRODUCT.id);
  });

  it("marks products that are already in the collection and blocks them", () => {
    render(<ProductPicker {...baseProps} alreadyAdded={[PRODUCT.id]} />);

    // Base UI's checkbox is a span with `aria-disabled`, not a native
    // `disabled` attribute, so `toBeDisabled()` would always fail here.
    expect(screen.getByTestId(`picker-toggle-${PRODUCT.id}`)).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByText("collections.picker_already_added")).toBeVisible();
  });

  it("confirms only when something is selected", async () => {
    const onConfirm = vi.fn();

    const { unmount } = render(<ProductPicker {...baseProps} />);
    expect(screen.getByTestId("picker-confirm")).toBeDisabled();
    unmount();

    render(
      <ProductPicker
        {...baseProps}
        selected={[OTHER.id]}
        onConfirm={onConfirm}
      />,
    );

    expect(
      screen.getByText(/collections\.picker_selected_prefix/),
    ).toHaveTextContent("1");
    await userEvent.click(screen.getByTestId("picker-confirm"));

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("explains an empty search instead of showing an empty table", () => {
    render(<ProductPicker {...baseProps} products={[]} />);

    expect(screen.getByTestId("picker-empty")).toHaveTextContent(
      "collections.picker_empty",
    );
  });

  it("shows skeletons while the catalog query is in flight", () => {
    render(<ProductPicker {...baseProps} products={[]} loading />);

    expect(screen.getByTestId("picker-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("picker-empty")).toBeNull();
  });

  it("pushes the search term up to the route", async () => {
    const onQueryChange = vi.fn();

    render(<ProductPicker {...baseProps} onQueryChange={onQueryChange} />);

    await userEvent.type(screen.getByTestId("picker-search"), "ao");

    expect(onQueryChange).toHaveBeenCalled();
  });
});
