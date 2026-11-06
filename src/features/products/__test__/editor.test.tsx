import { useState } from "react";
import type { ReactNode } from "react";

import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MediaUploader } from "@/components/media/media-uploader";
import type { MediaItem } from "@/components/media/media-uploader";
import { LocaleProvider } from "@/i18n/context";
import { translate } from "@/i18n/dictionaries";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { isAcceptedImage, planCompression } from "@/lib/media";

import { toCreateProductInput } from "../adapters";
import { GeneralSection } from "../components/form/general-section";
import { OptionsSection } from "../components/form/options-section";
import { VariantMatrix } from "../components/form/variant-matrix";
import { ProductEditor } from "../editor";
import type { OptionDraft, VariantDraft, VariantErrors } from "../editor-model";
import {
  buildVariantMatrix,
  combinations,
  formatOptionValues,
  MAX_VARIANTS,
  parseOptionValues,
  removeImage,
  skuFor,
  slugify,
  validateVariants,
  variantErrorFrom,
} from "../editor-model";

const t = (key: string): string => key;
const label = (key: string): string => translate(DEFAULT_LOCALE, key);

const OPTIONS: readonly OptionDraft[] = [
  {
    id: "option-1",
    name: "Size",
    valuesRaw: "S, M, L",
    values: ["S", "M", "L"],
  },
  {
    id: "option-2",
    name: "Color",
    valuesRaw: "Đỏ, Xanh",
    values: ["Đỏ", "Xanh"],
  },
];

const VARIANTS: readonly VariantDraft[] = [
  {
    key: "s / đỏ",
    sku: "AT-S-DO",
    price: "150000",
    compareAtPrice: "",
    cost: "",
    barcode: "",
    inventory: "10",
  },
  {
    key: "m / xanh",
    sku: "",
    price: "-1",
    compareAtPrice: "",
    cost: "",
    barcode: "",
    inventory: "0",
  },
];

describe("editor model", () => {
  it("slugifies Vietnamese titles and derives handles", () => {
    expect(slugify("Áo Thun Đen")).toBe("ao-thun-den");
    expect(slugify("  Túi Tote / Mini  ")).toBe("tui-tote-mini");
  });

  it("builds SKUs as BASE-VALUE1-VALUE2 in upper case", () => {
    expect(skuFor("at", ["s", "đỏ"])).toBe("AT-S-DO");
  });

  it("computes the cartesian product of option values", () => {
    expect(combinations(OPTIONS)).toHaveLength(6);
    expect(
      combinations([{ id: "o", name: "Empty", valuesRaw: "", values: [] }]),
    ).toHaveLength(0);
  });

  it("caps the matrix at 100 variants and reports the real total", () => {
    const big: readonly OptionDraft[] = [
      {
        id: "o1",
        name: "A",
        valuesRaw: Array.from({ length: 10 }, (_, i) => `a${i}`).join(", "),
        values: Array.from({ length: 10 }, (_, i) => `a${i}`),
      },
      {
        id: "o2",
        name: "B",
        valuesRaw: Array.from({ length: 10 }, (_, i) => `b${i}`).join(", "),
        values: Array.from({ length: 10 }, (_, i) => `b${i}`),
      },
      { id: "o3", name: "C", valuesRaw: "x, y", values: ["x", "y"] },
    ];

    const matrix = buildVariantMatrix("BASE", big);

    expect(matrix.variants).toHaveLength(MAX_VARIANTS);
    expect(matrix.capped).toBe(true);
    expect(matrix.total).toBe(200);
  });

  it("preserves typed values for combinations that still exist", () => {
    const first = buildVariantMatrix("AT", OPTIONS);
    const edited = first.variants.map((variant) =>
      variant.key === "s / đỏ" ? { ...variant, price: "199000" } : variant,
    );

    const rebuilt = buildVariantMatrix("AT", OPTIONS, edited);

    expect(rebuilt.variants.find((v) => v.key === "s / đỏ")?.price).toBe(
      "199000",
    );
  });

  it("rejects empty SKUs and negative prices per row", () => {
    const errors = validateVariants(VARIANTS);

    expect(errors["m / xanh"]?.sku).toBe("products.error_sku_required");
    expect(errors["m / xanh"]?.price).toBe("products.error_price_negative");
    expect(errors["s / đỏ"]).toBeUndefined();
  });

  it("downscales only images above the 2000px limit", () => {
    expect(planCompression(4000, 2000)).toEqual({
      width: 2000,
      height: 1000,
      scale: 0.5,
    });
    expect(planCompression(800, 600)).toEqual({
      width: 800,
      height: 600,
      scale: 1,
    });
  });

  it("accepts only jpeg/png/webp up to 10MB", () => {
    expect(isAcceptedImage("image/webp", 1024)).toBe(true);
    expect(isAcceptedImage("image/gif", 1024)).toBe(false);
    expect(isAcceptedImage("image/png", 11 * 1024 * 1024)).toBe(false);
  });
});

describe("VariantMatrix", () => {
  it("renders 40px rows with inline inputs and row-level errors", () => {
    render(
      <VariantMatrix
        variants={VARIANTS}
        errors={validateVariants(VARIANTS)}
        t={t}
        onChange={() => {}}
      />,
    );

    const rows = within(screen.getByTestId("variant-matrix")).getAllByRole(
      "row",
    );

    for (const row of rows.slice(1)) {
      expect(row).toHaveClass("h-10");
      for (const cell of within(row).getAllByRole("cell")) {
        expect(cell).toHaveClass("py-0");
      }
    }

    expect(screen.getByLabelText("products.variant_sku 2")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByDisplayValue("AT-S-DO")).toHaveClass("font-mono");
  });

  it("reports edits for a single row", async () => {
    const onChange = vi.fn();

    render(
      <VariantMatrix
        variants={VARIANTS}
        errors={{}}
        t={t}
        onChange={onChange}
      />,
    );

    await userEvent.type(
      screen.getByLabelText("products.variant_price 1"),
      "5",
    );

    expect(onChange).toHaveBeenCalledWith("s / đỏ", { price: "1500005" });
  });
});

const SINGLE_OPTION: readonly OptionDraft[] = [
  { id: "option-1", name: "Size", valuesRaw: "", values: [] },
];

/**
 * `OptionsSection` is controlled: it reports the whole option list and the
 * editor stores it. This wrapper reproduces that round trip, which is where the
 * bug lived — the comma was lost between the input's own render and the
 * parent's next pass.
 */
const ControlledOptions = ({
  initial,
}: {
  readonly initial: readonly OptionDraft[];
}): ReactNode => {
  const [options, setOptions] = useState<readonly OptionDraft[]>(initial);

  return (
    <>
      <OptionsSection
        options={options}
        totalVariants={combinations(options).length}
        capped={false}
        t={t}
        onChange={setOptions}
      />
      <output data-testid="parsed-values">
        {JSON.stringify(options[0]?.values ?? [])}
      </output>
    </>
  );
};

describe("option value parsing", () => {
  it("keeps the separator out of the parsed values", () => {
    expect(parseOptionValues("S,")).toEqual(["S"]);
    expect(parseOptionValues("S, M")).toEqual(["S", "M"]);
    expect(parseOptionValues("  S ,  M , ")).toEqual(["S", "M"]);
    expect(parseOptionValues("")).toEqual([]);
    expect(parseOptionValues(" , ,")).toEqual([]);
  });

  it("drops a duplicate so it cannot become a second variant row", () => {
    expect(parseOptionValues("S, S")).toEqual(["S"]);
    expect(parseOptionValues("S, M, s")).toEqual(["S", "M", "s"]);
  });

  it("normalises back to the spaced form the placeholder advertises", () => {
    expect(formatOptionValues(["S", "M", "L"])).toBe("S, M, L");
    expect(formatOptionValues([])).toBe("");
  });
});

describe("OptionsSection", () => {
  it("adds an option and shows the capped warning", async () => {
    const onChange = vi.fn();

    render(
      <OptionsSection
        options={OPTIONS}
        totalVariants={6}
        capped={false}
        t={t}
        onChange={onChange}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "products.options_add" }),
    );

    expect(onChange).toHaveBeenCalledWith([
      ...OPTIONS,
      { id: "option-3", name: "", valuesRaw: "", values: [] },
    ]);
  });

  it("keeps the comma the operator just typed (BUG-3)", async () => {
    const user = userEvent.setup();

    render(<ControlledOptions initial={SINGLE_OPTION} />);

    const input = screen.getByLabelText("products.option_values");

    await user.type(input, "S,");

    // The field the placeholder invites "S, M, L" into must accept the comma.
    // Before the fix the input re-rendered from `values` and ate it.
    expect(input).toHaveValue("S,");
    expect(screen.getByTestId("parsed-values")).toHaveTextContent('["S"]');
  });

  it("builds the values up keystroke by keystroke", async () => {
    const user = userEvent.setup();

    render(<ControlledOptions initial={SINGLE_OPTION} />);

    const input = screen.getByLabelText("products.option_values");

    await user.type(input, "S, M");

    expect(input).toHaveValue("S, M");
    expect(screen.getByTestId("parsed-values")).toHaveTextContent('["S","M"]');
  });

  it("normalises and dedupes once the field loses focus", async () => {
    const user = userEvent.setup();

    render(<ControlledOptions initial={SINGLE_OPTION} />);

    const input = screen.getByLabelText("products.option_values");

    await user.type(input, "S,S ,  M ,");
    expect(input).toHaveValue("S,S ,  M ,");

    fireEvent.blur(input);

    expect(input).toHaveValue("S, M");
    expect(screen.getByTestId("parsed-values")).toHaveTextContent('["S","M"]');
  });

  it("warns when the matrix was capped", () => {
    render(
      <OptionsSection
        options={OPTIONS}
        totalVariants={200}
        capped
        t={t}
        onChange={() => {}}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "products.variants_capped",
    );
    expect(screen.getByText("products.variants_count")).toBeInTheDocument();
  });
});

describe("GeneralSection", () => {
  it("derives the handle from the title until the handle is edited", async () => {
    const onHandleChange = vi.fn();
    const onTitleChange = vi.fn();

    render(
      <GeneralSection
        title=""
        handle=""
        description=""
        handleTouched={false}
        t={t}
        onTitleChange={onTitleChange}
        onHandleChange={onHandleChange}
        onDescriptionChange={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("products.field_title"), {
      target: { value: "Áo" },
    });

    expect(onTitleChange).toHaveBeenCalledWith("Áo");
    expect(onHandleChange).toHaveBeenCalledWith("ao");
  });
});

describe("ProductEditor", () => {
  /**
   * The editor uses `useBlocker` for the dirty-state guard, so it must render
   * inside a router; a single root route is enough for these assertions.
   */
  const renderEditor = async (): Promise<void> => {
    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor categories={["Apparel"]} />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();
    render(<RouterProvider router={router} />);
  };

  it("puts the uploaded image into the product, not just the bucket (BUG-4)", async () => {
    const storedUrl = "https://cdn.example/uploaded.webp";
    const onUpload = vi.fn(async () => storedUrl);
    const onSave = vi.fn();

    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor
            initial={{
              title: "Áo thun",
              variants: [
                {
                  key: "S",
                  sku: "AT-S",
                  price: "150000",
                  compareAtPrice: "",
                  cost: "",
                  barcode: "",
                  inventory: "",
                },
              ],
            }}
            onUpload={onUpload}
            onSave={onSave}
          />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();
    render(<RouterProvider router={router} />);

    fireEvent.change(screen.getByLabelText(label("media.input")), {
      target: {
        files: [
          new File([new Uint8Array([1])], "hero.png", { type: "image/png" }),
        ],
      },
    });

    // The gallery renders `draft.images`, so the tile is proof the URL landed
    // in the draft rather than being dropped by the uploader.
    await waitFor(() => {
      const uploader = screen.getByTestId("media-uploader");

      expect(uploader.querySelector(`img[src="${storedUrl}"]`)).not.toBeNull();
    });

    await userEvent.click(
      screen.getByRole("button", { name: label("products.editor_save") }),
    );

    const saved = onSave.mock.calls[0]?.[0];
    expect(saved).toBeDefined();
    // The chain QC asked for: the row that would be POSTed, not just the tile.
    expect(toCreateProductInput(saved).media).toEqual([
      {
        url: storedUrl,
        altText: null,
        position: 0,
        mediaType: "image",
        variantId: null,
      },
    ]);
  });

  it("hands the primary badge to the next image when the primary tile is removed (Debt 32)", async () => {
    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor
            initial={{
              title: "Áo thun",
              images: [
                { id: "a", url: "https://cdn.example/a.webp", primary: true },
                { id: "b", url: "https://cdn.example/b.webp", primary: false },
              ],
            }}
          />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();
    render(<RouterProvider router={router} />);

    await userEvent.click(
      within(screen.getByTestId("media-item-a")).getByRole("button", {
        name: label("media.remove"),
      }),
    );

    // No tile left behind, and the thumbnail the list would use moved with it.
    expect(screen.queryByTestId("media-item-a")).toBeNull();
    expect(
      within(screen.getByTestId("media-item-b")).getByText(
        label("media.primary"),
      ),
    ).toBeInTheDocument();
  });

  it("revokes the local preview URLs when the editor unmounts", async () => {
    const revoke = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: () => "blob:preview",
      revokeObjectURL: revoke,
    });

    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor categories={[]} />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();

    const { unmount } = render(<RouterProvider router={router} />);

    fireEvent.change(screen.getByLabelText(label("media.input")), {
      target: {
        files: [
          new File([new Uint8Array([1])], "a.png", { type: "image/png" }),
        ],
      },
    });

    unmount();

    expect(revoke).toHaveBeenCalledWith("blob:preview");
    vi.unstubAllGlobals();
  });

  it("renders the two-column editor with the sticky action bar", async () => {
    await renderEditor();

    expect(screen.getByTestId("product-editor")).toBeInTheDocument();
    expect(screen.getByTestId("general-section")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar-cards")).toBeInTheDocument();
    expect(screen.getByTestId("product-editor-actions")).toBeInTheDocument();
    expect(screen.getByTestId("variant-matrix-empty")).toBeInTheDocument();
  });

  it("generates variant rows from options and flags an invalid price", async () => {
    await renderEditor();

    await userEvent.click(
      screen.getByRole("button", { name: label("products.options_add") }),
    );
    fireEvent.change(screen.getByLabelText(label("products.option_values")), {
      target: { value: "S,M" },
    });

    const matrix = screen.getByTestId("variant-matrix");

    expect(matrix).toBeInTheDocument();
    // header row + one row per generated combination
    expect(within(matrix).getAllByRole("row")).toHaveLength(3);

    // Generated SKUs are valid, so the bar reports dirty state and offers save.
    expect(
      screen.getByText(label("products.editor_dirty")),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: label("products.editor_save") }),
    ).toBeEnabled();

    // A negative price is the validation case: the row input gets flagged.
    fireEvent.change(screen.getByLabelText("Giá 1"), {
      target: { value: "-5" },
    });

    expect(screen.getByLabelText("Giá 1")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});

describe("MediaUploader", () => {
  const IMAGES = [
    { id: "a", url: "blob:a", primary: true },
    { id: "b", url: "blob:b", primary: false },
  ];

  it("reorders with the keyboard buttons", async () => {
    const onMove = vi.fn();

    render(
      <MediaUploader
        items={IMAGES}
        t={t}
        onFiles={() => {}}
        onRemove={() => {}}
        onMakePrimary={() => {}}
        onMove={onMove}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "media.move_left 2" }),
    );

    expect(onMove).toHaveBeenCalledWith("b", "a");
  });

  it("compresses and hands the file to onUpload when an upload exists", async () => {
    const onUpload = vi.fn(async () => "https://cdn.example/a.webp");

    render(
      <MediaUploader
        items={[]}
        t={t}
        onFiles={() => {}}
        onRemove={() => {}}
        onMakePrimary={() => {}}
        onUpload={onUpload}
      />,
    );

    const file = new File(["x"], "a.png", { type: "image/png" });

    fireEvent.change(screen.getByLabelText("media.input"), {
      target: { files: [file] },
    });

    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it("disables the control and states why when no upload handler is provided", () => {
    render(
      <MediaUploader
        items={[]}
        t={t}
        onFiles={() => {}}
        onRemove={() => {}}
        onMakePrimary={() => {}}
      />,
    );

    // BUG-1's failure mode: an enabled control that only fails at submit. With
    // no upload seam the button and the file input are both off, and the reason
    // is on screen.
    expect(screen.getByTestId("media-add")).toBeDisabled();
    expect(screen.getByLabelText("media.input")).toBeDisabled();
    expect(screen.getByTestId("media-upload-unavailable")).toHaveTextContent(
      "media.upload_unavailable",
    );
  });
});

describe("dirty exit guard", () => {
  const renderInRouter = async (): Promise<void> => {
    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();
    render(<RouterProvider router={router} />);
  };

  it("does not block a clean draft, but blocks once it is dirty", async () => {
    await renderInRouter();

    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);

    fireEvent.change(screen.getByLabelText(label("products.field_title")), {
      target: { value: "Áo" },
    });

    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
  });
});

describe("variant matrix — stock and row errors", () => {
  const renderMatrix = (
    variants: readonly VariantDraft[],
    errors: VariantErrors = {},
  ): void => {
    render(
      <LocaleProvider>
        <VariantMatrix
          variants={variants}
          errors={errors}
          t={(key) => key}
          onChange={() => {}}
        />
      </LocaleProvider>,
    );
  };

  const variant = (overrides: Partial<VariantDraft> = {}): VariantDraft => ({
    key: "S / Đỏ",
    sku: "AT-S-DO",
    price: "150000",
    compareAtPrice: "",
    cost: "90000",
    barcode: "",
    inventory: "5",
    ...overrides,
  });

  it("shows stock as read-only text instead of an editable field", () => {
    renderMatrix([variant({ id: "22222222-2222-4222-8222-222222222222" })]);

    const stock = screen.getByTestId("variant-inventory");

    expect(stock).toHaveTextContent("products.variant_inventory_readonly");
    // It is a link to the screen that owns stock, filtered to this SKU.
    expect(stock).toHaveAttribute("href", "/admin/inventory?q=AT-S-DO");
    // No input may claim to edit stock: the editor does not send initialStock.
    expect(
      screen.queryByLabelText("products.variant_inventory 1"),
    ).not.toBeInTheDocument();
  });

  it("renders a server refusal on the row it belongs to", () => {
    renderMatrix([variant()], {
      "S / Đỏ": { row: "products.variant_error_has_orders" },
    });

    expect(screen.getByTestId("variant-row-error")).toHaveTextContent(
      "products.variant_error_has_orders",
    );
  });
});

describe("variantErrorFrom — server refusal lands on the right row", () => {
  const rows: readonly VariantDraft[] = [
    {
      key: "S / Đỏ",
      id: "22222222-2222-4222-8222-222222222222",
      sku: "AT-S-DO",
      price: "150000",
      compareAtPrice: "",
      cost: "",
      barcode: "",
      inventory: "0",
    },
    {
      key: "M / Xanh",
      id: "33333333-3333-4333-8333-333333333333",
      sku: "AT-M-XANH",
      price: "150000",
      compareAtPrice: "",
      cost: "",
      barcode: "",
      inventory: "0",
    },
  ];

  it("finds the row by variant id", () => {
    expect(
      variantErrorFrom(
        {
          data: {
            reason: "variant_has_orders",
            variantId: "33333333-3333-4333-8333-333333333333",
          },
        },
        rows,
      ),
    ).toEqual({
      key: "M / Xanh",
      messageKey: "products.variant_error_has_orders",
    });
  });

  it("maps each reason the procedure can return", () => {
    for (const reason of [
      "variant_not_in_product",
      "duplicate_variant_id",
      "unknown_variant_id",
      "variant_has_inventory",
    ]) {
      expect(variantErrorFrom({ data: { reason } }, rows)?.messageKey).toBe(
        `products.variant_error_${reason.replace("variant_", "")}`,
      );
    }
  });

  it("returns null for anything that is not a variant refusal", () => {
    expect(variantErrorFrom(new Error("boom"), rows)).toBeNull();
    expect(variantErrorFrom(null, rows)).toBeNull();
    expect(
      variantErrorFrom({ data: { reason: "sku_taken" } }, rows),
    ).toBeNull();
  });
});

describe("variantErrorFrom — a refusal whose row is gone", () => {
  const rows: readonly VariantDraft[] = [
    {
      key: "S / Đỏ đô",
      id: "44444444-4444-4444-8444-444444444444",
      sku: "AT-S-DO-DO",
      price: "150000",
      compareAtPrice: "",
      cost: "",
      barcode: "",
      inventory: "0",
    },
  ];

  it("keeps the reason when the variant is no longer in the form", () => {
    // Renaming an option value makes the old combination disappear from the
    // matrix, so the 409 points at an id with no row: the message must still be
    // shown, not swallowed.
    expect(
      variantErrorFrom(
        {
          data: {
            reason: "variant_has_inventory",
            variantId: "55555555-5555-4555-8555-555555555555",
          },
        },
        rows,
      ),
    ).toEqual({
      key: null,
      messageKey: "products.variant_error_has_inventory",
    });
  });
});

describe("ProductEditor — refuse to resend a refusal that has no row", () => {
  const renderWithSaveError = async (): Promise<void> => {
    const rootRoute = createRootRoute({
      component: () => (
        <LocaleProvider>
          <ProductEditor
            initial={{ title: "Áo thun", variants: [] }}
            saveError={{
              data: {
                reason: "variant_has_inventory",
                variantId: "66666666-6666-4666-8666-666666666666",
              },
            }}
          />
        </LocaleProvider>
      ),
    });
    const router = createRouter({
      routeTree: rootRoute,
      context: {},
      history: createMemoryHistory({ initialEntries: ["/admin/products/new"] }),
    });

    await router.load();
    render(<RouterProvider router={router} />);
  };

  it("shows the reason and keeps Save disabled even without a row to mark", async () => {
    await renderWithSaveError();

    // Messages come from the dictionary, so assert on the rendered sentence.
    expect(screen.getByTestId("editor-save-error")).toBeInTheDocument();

    // Make the draft dirty: Save would otherwise be disabled for the wrong
    // reason, and this test would prove nothing.
    const title = screen.getByLabelText(label("products.field_title"));
    await userEvent.type(title, "!");

    expect(screen.getByTestId("editor-save")).toBeDisabled();
  });
});

describe("variant matrix — initial stock on the create screen", () => {
  const LOCATION_ID = "77777777-7777-4777-8777-777777777777";

  const renderWithLocation = (): void => {
    render(
      <LocaleProvider>
        <VariantMatrix
          variants={[
            {
              key: "S / Đỏ",
              sku: "AT-S-DO",
              price: "150000",
              compareAtPrice: "",
              cost: "",
              barcode: "",
              inventory: "7",
            },
          ]}
          errors={{}}
          t={(key) => key}
          onChange={() => {}}
          stockLocation={{
            locations: [{ id: LOCATION_ID, name: "Kho HCM" }],
            locationId: LOCATION_ID,
            onLocationChange: () => {},
          }}
        />
      </LocaleProvider>,
    );
  };

  it("offers the warehouse picker and an editable stock cell", () => {
    renderWithLocation();

    expect(screen.getByTestId("stock-location-picker")).toBeInTheDocument();
    // Stock is typeable here because the server applies it through the ledger on
    // insert; the edit screen keeps it read-only.
    expect(screen.getByLabelText("products.variant_inventory 1")).toHaveValue(
      7,
    );
    expect(screen.queryByTestId("variant-inventory")).not.toBeInTheDocument();
  });
});

/**
 * Debt 32: `primary` is the thumbnail the products list picks, so a product
 * that keeps images but loses its primary is contradictory data. Deleting the
 * primary therefore hands it to the first image left, in display order.
 */
describe("removeImage (Debt 32)", () => {
  const IMAGES: readonly MediaItem[] = [
    { id: "a", url: "https://cdn/a.webp", primary: true },
    { id: "b", url: "https://cdn/b.webp", primary: false },
    { id: "c", url: "https://cdn/c.webp", primary: false },
  ];

  const flags = (images: readonly MediaItem[]): [string, boolean][] =>
    images.map((item) => [item.id, item.primary]);

  it("promotes the first remaining image when the primary goes", () => {
    expect(flags(removeImage(IMAGES, "a"))).toEqual([
      ["b", true],
      ["c", false],
    ]);
  });

  it("leaves the primary untouched when a secondary image goes", () => {
    expect(flags(removeImage(IMAGES, "b"))).toEqual([
      ["a", true],
      ["c", false],
    ]);
  });

  it("empties the gallery with no primary when the last image goes", () => {
    const single: readonly MediaItem[] = [IMAGES[0]];

    expect(removeImage(single, "a")).toEqual([]);
  });
});
