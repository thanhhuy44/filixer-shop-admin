import { useState } from "react";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";

import { ImageLibraryGrid } from "../media/image-library-grid";
import { MultiImageField, tileBounds } from "../media/image-multi-select";
import type { ImageSelectMultipleProps } from "../media/image-select-types";

/**
 * Multi image field — Designer `multi-addendum.md` (M5).
 *
 * The array order is the whole state: index 0 is primary and the `position`
 * sent to the API. These tests pin the order semantics (move-to-front, undo at
 * the original index) rather than the visuals.
 */

interface MediaState {
  upload: ((file: File) => Promise<string>) | undefined;
  storageConfigured: boolean | undefined;
  missingStorageKeys: string[];
}

const mediaState = vi.hoisted((): MediaState => ({
  upload: undefined,
  storageConfigured: true,
  missingStorageKeys: [],
}));

vi.mock("@/hooks/use-media-upload", () => ({
  useMediaUpload: () => mediaState,
}));

interface LibraryState {
  items: {
    key: string;
    url: string;
    name: string;
    sizeBytes: number;
    lastModified: string | null;
  }[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  deleteImage: (
    url: string,
    options?: { readonly onDeleted?: () => void },
  ) => void;
  isDeleting: boolean;
  deletingUrl: string | null;
  deleteFailure: unknown;
  clearDeleteFailure: () => void;
}

const libraryState = vi.hoisted((): LibraryState => ({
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
}));

vi.mock("@/hooks/use-media-library", () => ({
  useMediaLibrary: () => libraryState,
}));

const url = (name: string): string => `https://cdn.example.com/${name}`;

const imageFile = (name = "hero.png", type = "image/png", size = 1024): File =>
  new File([new Uint8Array(size)], name, { type });

const item = (name: string) => ({
  key: `products/general/${name}`,
  url: url(name),
  name,
  sizeBytes: 1024,
  lastModified: "2026-11-11T00:00:00.000Z",
});

interface HarnessProps extends Partial<ImageSelectMultipleProps> {
  readonly initial?: readonly string[];
  readonly onChangeSpy: (value: readonly string[]) => void;
}

const Harness = ({ initial = [], onChangeSpy, ...props }: HarnessProps) => {
  const [value, setValue] = useState<readonly string[]>(initial);

  return (
    <MultiImageField
      multiple
      value={value}
      onChange={(next) => {
        onChangeSpy(next);
        setValue(next);
      }}
      scope="product"
      {...props}
    />
  );
};

const renderField = (
  initial: readonly string[],
  props: Partial<ImageSelectMultipleProps> = {},
) => {
  const onChange = vi.fn();

  render(
    <LocaleProvider initialLocale="en">
      <Harness initial={initial} onChangeSpy={onChange} {...props} />
    </LocaleProvider>,
  );

  return { onChange };
};

beforeEach(() => {
  mediaState.upload = async () => url("uploaded.webp");
  mediaState.storageConfigured = true;
  mediaState.missingStorageKeys = [];
  libraryState.items = [];
  libraryState.isLoading = false;
  libraryState.isError = false;
  libraryState.deleteFailure = null;
  libraryState.deleteImage = vi.fn();
});

describe("MultiImageField", () => {
  it("marks index 0 as primary and clicking a tile does not open the picker", async () => {
    renderField([url("a.webp"), url("b.webp")]);

    const first = screen.getByTestId("image-multi-tile-0");

    // Index 0 reflects primary through the star itself, not a separate badge.
    expect(within(first).getByTestId("image-multi-primary-0")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("image-multi-primary-1")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await userEvent.click(first.querySelector("img") as HTMLImageElement);

    expect(screen.queryByTestId("image-picker")).not.toBeInTheDocument();
  });

  it("removes an image and restores it at the same index on undo", async () => {
    const { onChange } = renderField([
      url("a.webp"),
      url("b.webp"),
      url("c.webp"),
    ]);

    await userEvent.click(screen.getByTestId("image-multi-remove-1"));

    expect(onChange).toHaveBeenLastCalledWith([url("a.webp"), url("c.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-undo-button"));

    expect(onChange).toHaveBeenLastCalledWith([
      url("a.webp"),
      url("b.webp"),
      url("c.webp"),
    ]);
  });

  it("makes an image primary by moving it to the front, not swapping", async () => {
    const { onChange } = renderField([
      url("a.webp"),
      url("b.webp"),
      url("c.webp"),
    ]);

    await userEvent.click(screen.getByTestId("image-multi-primary-2"));

    expect(onChange).toHaveBeenLastCalledWith([
      url("c.webp"),
      url("a.webp"),
      url("b.webp"),
    ]);
  });

  it("gives each tile a drag handle for pointer reordering", () => {
    renderField([url("a.webp"), url("b.webp")]);

    expect(screen.getByTestId("image-multi-drag-0")).toHaveAttribute(
      "aria-label",
      "Drag to reorder 1",
    );
    expect(screen.getByTestId("image-multi-drag-1")).toBeInTheDocument();
  });

  it("announces the new primary through the live region", async () => {
    renderField([url("a.webp"), url("b.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-primary-1"));

    expect(screen.getByTestId("image-multi-live")).toHaveTextContent(
      "This image is the primary one",
    );
  });

  it("caps the list at 20 images without truncating a longer value", () => {
    const many = Array.from({ length: 20 }, (_, index) => url(`${index}.webp`));

    renderField(many);

    expect(screen.getByTestId("image-multi-add")).toBeDisabled();
    expect(screen.getAllByTestId(/^image-multi-tile-/)).toHaveLength(20);
    expect(screen.getByTestId("image-multi-limit")).toHaveTextContent(
      "Maximum of 20 images reached.",
    );
  });

  it("states the count and which image is primary", () => {
    renderField([url("a.webp"), url("b.webp")]);

    expect(screen.getByTestId("image-multi-hint")).toHaveTextContent(
      "2/20 images · Hold the handle and drag to reorder. The first image is the primary one.",
    );
  });

  it("shows a static placeholder when a read-only field is empty", () => {
    renderField([], { readOnly: true });

    expect(screen.getByTestId("image-multi-empty")).toHaveTextContent(
      "No images",
    );
    expect(screen.queryByTestId("image-multi-add")).toBeNull();
  });

  it("shows no write actions for a read-only field", () => {
    renderField([url("a.webp")], { readOnly: true });

    expect(screen.queryByTestId("image-multi-add")).toBeNull();
    expect(screen.queryByTestId("image-multi-remove-0")).toBeNull();

    // The image itself is still readable.
    expect(
      screen.getByTestId("image-multi-tile-0").querySelector("img"),
    ).not.toBeNull();
  });

  it("still shows images when storage is missing, and names the variables", () => {
    mediaState.storageConfigured = false;
    mediaState.missingStorageKeys = ["S3_BUCKET"];

    renderField([url("a.webp")]);

    expect(screen.getByTestId("image-multi-disabled-reason")).toHaveTextContent(
      "S3_BUCKET",
    );
    expect(screen.getByTestId("image-multi-tile-0")).toBeInTheDocument();
  });
});

describe("MultiImageField focus restoration (TASK-15.3)", () => {
  it("moves focus to the tile that slid into the removed slot", async () => {
    renderField([url("a.webp"), url("b.webp"), url("c.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-remove-1"));

    await waitFor(() => {
      expect(screen.getByTestId("image-multi-drag-1")).toHaveFocus();
    });
  });

  it("falls back to the add button when the last tile is removed", async () => {
    renderField([url("a.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-remove-0"));

    await waitFor(() => {
      expect(screen.getByTestId("image-multi-add")).toHaveFocus();
    });
  });
});

describe("tileBounds (TASK-15.3)", () => {
  it("returns the measured size of a laid-out tile", () => {
    const element = document.createElement("div");

    element.getBoundingClientRect = () =>
      ({ width: 180, height: 135 }) as DOMRect;

    expect(tileBounds(element)).toEqual({ width: 180, height: 135 });
  });

  it("returns null when there is nothing to measure", () => {
    expect(tileBounds(null)).toBeNull();

    const element = document.createElement("div");

    element.getBoundingClientRect = () => ({ width: 0, height: 0 }) as DOMRect;

    expect(tileBounds(element)).toBeNull();
  });
});

describe("MultiImageField picker", () => {
  it("returns focus to the add button after Escape (TASK-15.13)", async () => {
    const add = screen.queryByTestId("image-multi-add");

    renderField([]);

    const trigger = screen.getByTestId("image-multi-add");

    expect(add).toBeNull();

    await userEvent.click(trigger);
    expect(await screen.findByTestId("image-picker")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await waitFor(() => {
      expect(screen.queryByTestId("image-picker")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });

    // Let any deferred focus job from the closing dialog run inside this test,
    // so it cannot steal focus in the next one (ids repeat across test roots).
    await new Promise((resolve) => setTimeout(resolve, 50));
  });

  it("numbers the selection and confirms the whole ordered list", async () => {
    libraryState.items = [item("a.webp"), item("b.webp")];
    const { onChange } = renderField([]);

    await userEvent.click(screen.getByTestId("image-multi-add"));
    await userEvent.click(screen.getByTestId("image-picker-tile-1"));
    await userEvent.click(screen.getByTestId("image-picker-tile-0"));

    expect(screen.getByTestId("image-picker-selection-1")).toHaveTextContent(
      "1",
    );
    expect(screen.getByTestId("image-picker-selection-0")).toHaveTextContent(
      "2",
    );

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenLastCalledWith([url("b.webp"), url("a.webp")]);
  });

  it("deselects a chosen tile when it is clicked again", async () => {
    libraryState.items = [item("a.webp"), item("b.webp")];
    const { onChange } = renderField([]);

    await userEvent.click(screen.getByTestId("image-multi-add"));
    await userEvent.click(screen.getByTestId("image-picker-tile-0"));
    await userEvent.click(screen.getByTestId("image-picker-tile-1"));
    await userEvent.click(screen.getByTestId("image-picker-tile-0"));

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenLastCalledWith([url("b.webp")]);
  });

  it("pins selected images that live outside the loaded page", async () => {
    libraryState.items = [item("a.webp")];
    renderField([url("off-page.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-add"));

    const pinned = screen.getByTestId("image-picker-tile-pinned-0");

    expect(pinned).toBeInTheDocument();
    expect(
      screen.getByTestId("image-picker-selection-pinned-0"),
    ).toHaveTextContent("1");

    // Deselecting the off-page image has to be possible without loading more.
    await userEvent.click(pinned);

    expect(
      screen.queryByTestId("image-picker-tile-pinned-0"),
    ).not.toBeInTheDocument();
  });

  it("appends an uploaded image to the selection and the list", async () => {
    mediaState.upload = async () => url("uploaded.webp");
    const { onChange } = renderField([url("a.webp")]);

    await userEvent.click(screen.getByTestId("image-multi-add"));
    fireEvent.change(screen.getByTestId("image-upload-input"), {
      target: { files: [imageFile()] },
    });

    await waitFor(() => {
      expect(screen.getByTestId("image-picker-tile-0")).toHaveAttribute(
        "aria-label",
        "hero.png",
      );
    });

    expect(screen.getByTestId("image-picker-confirm")).toBeEnabled();

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenLastCalledWith([
      url("a.webp"),
      url("uploaded.webp"),
    ]);
  });

  it("drops a deleted object out of the field value", async () => {
    const target = item("a.webp");
    libraryState.items = [target];
    const onChange = vi.fn();
    libraryState.deleteImage = vi.fn(
      (_url: string, options?: { readonly onDeleted?: () => void }): void =>
        options?.onDeleted?.(),
    );

    const HarnessDelete = () => {
      const [value, setValue] = useState<readonly string[]>([target.url]);

      return (
        <LocaleProvider initialLocale="en">
          <MultiImageField
            multiple
            scope="product"
            value={value}
            onChange={(next) => {
              onChange(next);
              setValue(next);
            }}
          />
        </LocaleProvider>
      );
    };

    render(<HarnessDelete />);

    await userEvent.click(screen.getByTestId("image-multi-add"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));
    await userEvent.click(screen.getByTestId("image-delete-confirm"));

    await waitFor(() => {
      expect(onChange).toHaveBeenLastCalledWith([]);
    });
  });
});

describe("ImageLibraryGrid limits", () => {
  it("announces unselected tiles as unavailable when the cap is reached", () => {
    render(
      <LocaleProvider initialLocale="en">
        <ImageLibraryGrid
          items={[
            { key: "k1", url: url("a.webp"), name: "a.webp" },
            { key: "k2", url: url("b.webp"), name: "b.webp" },
          ]}
          selectedUrls={[url("a.webp")]}
          multiple
          atLimit
          onPick={() => {}}
          onRequestDelete={() => {}}
          t={(key) => key}
        />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("image-picker-tile-1")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByTestId("image-picker-tile-0")).not.toHaveAttribute(
      "aria-disabled",
    );
  });
});
