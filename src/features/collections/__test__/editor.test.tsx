import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";

import { CollectionEditor } from "../editor-form";
import type { CollectionDraft } from "../editor-model";
import { emptyCollectionDraft, makeRule, withTitle } from "../editor-model";

vi.mock("@/hooks/use-media-upload", () => ({
  useMediaUpload: () => ({
    upload: async () => "https://cdn.example.com/uploaded.webp",
    storageConfigured: true,
    missingStorageKeys: [],
  }),
}));

vi.mock("@/hooks/use-media-library", () => ({
  useMediaLibrary: () => ({
    items: [],
    isLoading: false,
    isError: false,
    refetch: () => {},
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: () => {},
    deleteImage: () => {},
    isDeleting: false,
    deletingUrl: null,
    deleteFailure: null,
    clearDeleteFailure: () => {},
  }),
}));

const draftOf = (
  overrides: Partial<CollectionDraft> = {},
): CollectionDraft => ({
  ...emptyCollectionDraft(),
  title: "Áo thun mùa hè",
  slug: "ao-thun-mua-he",
  slugTouched: true,
  ...overrides,
});

const baseProps = {
  errors: {},
  canWrite: true,
  isNew: true,
  isSaving: false,
  previewCount: null,
  previewPending: false,
  pickerProducts: [],
  productsById: {},
  pickerLoading: false,
  onDraftChange: vi.fn(),
  onSave: vi.fn(),
  onCancel: vi.fn(),
  onDelete: vi.fn(),
  onPickerSearch: vi.fn(),
  onPickerAdd: vi.fn(),
};

const renderEditor = (
  overrides: Partial<Parameters<typeof CollectionEditor>[0]> = {},
): ReturnType<typeof render> => {
  const draft = overrides.draft ?? draftOf();

  return render(
    <LocaleProvider initialLocale="en">
      <CollectionEditor
        {...baseProps}
        draft={draft}
        saved={draft}
        {...overrides}
      />
    </LocaleProvider>,
  );
};

describe("CollectionEditor", () => {
  it("names the create screen with exactly one h1 (TASK-15.11)", () => {
    renderEditor();

    const headings = screen.getAllByRole("heading", { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("New collection");
  });

  it("names the edit screen after the saved collection (TASK-15.11)", () => {
    renderEditor({ isNew: false });

    const headings = screen.getAllByRole("heading", { level: 1 });

    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Áo thun mùa hè");
  });

  it("renders the identity fields from the draft", () => {
    renderEditor();

    expect(screen.getByTestId("collection-title")).toHaveValue(
      "Áo thun mùa hè",
    );
    expect(screen.getByTestId("collection-slug")).toHaveValue("ao-thun-mua-he");
    expect(screen.getByTestId("collection-description")).toHaveValue("");
  });

  it("autofills the slug while the user types the title", async () => {
    const onDraftChange = vi.fn();
    const draft = draftOf({ slug: "", slugTouched: false, title: "" });

    renderEditor({ draft, onDraftChange });

    // A controlled input whose parent is a spy never receives the value back,
    // so typing character by character would push single letters; one change
    // event is what the component actually sees from the browser.
    fireEvent.change(screen.getByTestId("collection-title"), {
      target: { value: "Đồ mùa đông" },
    });

    expect(onDraftChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "do-mua-dong" }),
    );
  });

  it("stops autofilling once the slug is edited by hand", async () => {
    const onDraftChange = vi.fn();

    renderEditor({ onDraftChange });

    // One change event: a controlled input whose parent is a spy never gets the
    // value back, so character-by-character typing would push single letters.
    fireEvent.change(screen.getByTestId("collection-slug"), {
      target: { value: "ao-thun-mua-he-v2" },
    });

    expect(onDraftChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ slug: "ao-thun-mua-he-v2", slugTouched: true }),
    );
  });

  it("shows the rule builder only for a smart collection", () => {
    const { unmount } = renderEditor();
    expect(screen.queryByTestId("rule-builder")).toBeNull();
    unmount();

    renderEditor({ draft: draftOf({ type: "smart", rules: [makeRule()] }) });

    expect(screen.getByTestId("rule-builder")).toBeInTheDocument();
  });

  it("shows a manual product's name and thumbnail instead of its id", () => {
    const productId = "11111111-1111-4111-8111-111111111111";

    renderEditor({
      draft: draftOf({ productIds: [productId] }),
      productsById: {
        [productId]: {
          id: productId,
          title: "Áo thun cotton",
          sku: "AT-001",
          priceMin: 150000,
          thumbnailUrl: "https://cdn.test/ao.webp",
        },
      },
    });

    const row = screen.getByTestId(`collection-product-${productId}`);

    expect(row).toHaveTextContent("Áo thun cotton");
    expect(row).toHaveTextContent("AT-001");
    expect(row.querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn.test/ao.webp",
    );
  });

  it("falls back to the id when the product row is not loaded", () => {
    const productId = "22222222-2222-4222-8222-222222222222";

    renderEditor({ draft: draftOf({ productIds: [productId] }) });

    expect(
      screen.getByTestId(`collection-product-${productId}`),
    ).toHaveTextContent(productId);
  });

  it("opens the product picker for a manual collection", async () => {
    renderEditor();

    await userEvent.click(screen.getByTestId("collection-add-products"));

    expect(screen.getByTestId("product-picker")).toBeInTheDocument();
  });

  it("reports the published toggle", async () => {
    const onDraftChange = vi.fn();

    renderEditor({ onDraftChange });

    await userEvent.click(screen.getByTestId("collection-published"));

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ isPublished: true }),
    );
  });

  it("shows the sticky footer only when the draft differs from what was saved", () => {
    const saved = draftOf();
    const dirty = withTitle(saved, "Tên khác");

    const { unmount } = renderEditor({ draft: saved, saved });
    expect(screen.queryByTestId("collection-dirty-footer")).toBeNull();
    unmount();

    renderEditor({ draft: dirty, saved });

    expect(screen.getByTestId("collection-dirty-footer")).toBeInTheDocument();
  });

  it("offers delete only on an existing collection for a role that may write", () => {
    const { unmount } = renderEditor();
    expect(screen.queryByTestId("collection-delete")).toBeNull();
    unmount();

    renderEditor({ isNew: false });
    expect(screen.getByTestId("collection-delete")).toBeInTheDocument();
  });

  it("disables every input for a read-only role", () => {
    renderEditor({ canWrite: false, isNew: false });

    expect(screen.getByTestId("collection-title")).toBeDisabled();
    expect(screen.getByTestId("collection-slug")).toBeDisabled();
    // Base UI renders the switch as a span with `aria-disabled`, not a native
    // `disabled` attribute.
    expect(screen.getByTestId("collection-published")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.queryByTestId("collection-delete")).toBeNull();
  });

  it("renders field errors next to their input", () => {
    renderEditor({
      errors: {
        title: "collections.error_title",
        slug: "collections.error_slug",
      },
    });

    // The editor translates through `useLocale`, so the assertion is on the
    // English copy, not on the key.
    expect(
      screen.getByText("Collection name is required."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Slug must be lowercase letters, numbers and single hyphens.",
      ),
    ).toBeInTheDocument();
  });
});
