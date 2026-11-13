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
import { MAX_UPLOAD_BYTES } from "@/lib/media";

import { ImageSelect } from "../media/image-select";
import type { ImageSelectSingleProps } from "../media/image-select";

/**
 * `ImageSelect` field + picker (M2).
 *
 * The two data seams are mocked at module level so the field is tested for what
 * it owns: the value contract, remove/undo, disabled/readOnly, and the dialog
 * flows. `useMediaUpload` is the real storage gate — here it is the knob that
 * says "configured / missing / loading".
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

const item = (name: string, url = `https://cdn.example.com/${name}`) => ({
  key: `collections/general/${name}`,
  url,
  name,
  sizeBytes: 1024,
  lastModified: "2026-11-11T00:00:00.000Z",
});

const imageFile = (name = "hero.png", type = "image/png", size = 1024): File =>
  new File([new Uint8Array(size)], name, { type });

interface HarnessProps extends Partial<ImageSelectSingleProps> {
  readonly initial?: string | null;
  readonly onChangeSpy: (value: string | null) => void;
}

/** Mirrors how RHF drives the component: the value really changes. */
const Harness = ({ initial = null, onChangeSpy, ...props }: HarnessProps) => {
  const [value, setValue] = useState<string | null>(initial);

  return (
    <ImageSelect
      value={value}
      onChange={(next) => {
        onChangeSpy(next);
        setValue(next);
      }}
      scope="collection"
      {...props}
    />
  );
};

/**
 * jsdom's `fireEvent.change(input, { target: { files } })` installs a plain
 * array-like that does NOT empty when the input value is reset, which is why
 * the original bug (spreading a live `FileList` after `value = ""`) passed 27
 * tests. This stands in for the browser: the list empties on reset, and the
 * object captured earlier sees it.
 */
class LiveFileList {
  #files: File[];

  constructor(files: readonly File[]) {
    this.#files = [...files];
  }

  get length(): number {
    return this.#files.length;
  }

  item(index: number): File | null {
    return this.#files[index] ?? null;
  }

  [Symbol.iterator](): ArrayIterator<File> {
    return this.#files[Symbol.iterator]();
  }

  clear(): void {
    this.#files = [];
  }
}

const setLiveFileList = (input: HTMLElement, files: readonly File[]): void => {
  const live = new LiveFileList(files);

  Object.defineProperty(input, "files", {
    configurable: true,
    get: (): LiveFileList => live,
  });
  Object.defineProperty(input, "value", {
    configurable: true,
    get: (): string => "",
    set: (): void => live.clear(),
  });
};

const renderField = (
  props: Partial<ImageSelectSingleProps> = {},
  initial: string | null = null,
) => {
  const onChange = vi.fn();
  const element = (next: Partial<ImageSelectSingleProps>) => (
    <LocaleProvider initialLocale="en">
      <Harness initial={initial} onChangeSpy={onChange} {...props} {...next} />
    </LocaleProvider>
  );
  const view = render(element({}));

  return {
    ...view,
    onChange,
    rerenderField: (next: Partial<ImageSelectSingleProps> = {}): void => {
      view.rerender(element(next));
    },
  };
};

beforeEach(() => {
  mediaState.upload = async () => "https://cdn.example.com/uploaded.webp";
  mediaState.storageConfigured = true;
  mediaState.missingStorageKeys = [];
  libraryState.items = [];
  libraryState.isLoading = false;
  libraryState.isError = false;
  libraryState.hasNextPage = false;
  libraryState.isFetchingNextPage = false;
  libraryState.fetchNextPage = () => {};
  libraryState.deleteImage = vi.fn();
  libraryState.isDeleting = false;
  libraryState.deletingUrl = null;
  libraryState.deleteFailure = null;
  libraryState.clearDeleteFailure = () => {};
});

describe("ImageSelect field", () => {
  it("renders an empty field as a real trigger button", async () => {
    renderField();

    const trigger = screen.getByTestId("image-select-trigger");

    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger).toHaveTextContent("Add image");
    expect(trigger).toHaveTextContent("JPEG, PNG or WebP · ≤10MB");

    await userEvent.click(trigger);

    expect(await screen.findByTestId("image-picker")).toBeInTheDocument();
  });

  it("shows the image and both actions when it has a value", () => {
    renderField({}, "https://cdn.example.com/a.webp");

    expect(screen.getByTestId("image-select-trigger")).toHaveAttribute(
      "aria-label",
      "Change image",
    );
    expect(screen.getByTestId("image-select-change")).toBeInTheDocument();
    expect(screen.getByTestId("image-select-remove")).toBeInTheDocument();
    expect(screen.getByAltText("a.webp")).toBeInTheDocument();
  });

  it("strips the uuid prefix from the preview alt text", () => {
    renderField(
      {},
      "https://cdn.example.com/4f1c2f2e-1111-4222-8333-444455556666-hero.webp",
    );

    expect(screen.getByAltText("hero.webp")).toBeInTheDocument();
  });

  it("removes only the value and offers undo — no server call", async () => {
    const url = "https://cdn.example.com/a.webp";
    const { onChange } = renderField({}, url);

    await userEvent.click(screen.getByTestId("image-select-remove"));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(null);

    const undo = await screen.findByTestId("image-select-undo-button");

    await userEvent.click(undo);

    expect(onChange).toHaveBeenLastCalledWith(url);
  });

  it("renders the error message and marks the trigger invalid", () => {
    renderField({ error: "Image is required" });

    expect(screen.getByTestId("image-select-trigger")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByTestId("image-select-error")).toHaveTextContent(
      "Image is required",
    );
  });

  it("blocks interaction and states why when disabled", async () => {
    renderField({ disabled: true, disabledReason: "No permission" });

    const trigger = screen.getByTestId("image-select-trigger");

    expect(trigger).toBeDisabled();
    expect(
      screen.getByTestId("image-select-disabled-reason"),
    ).toHaveTextContent("No permission");

    await userEvent.click(trigger);

    expect(screen.queryByTestId("image-picker")).not.toBeInTheDocument();
  });

  it("keeps readOnly readable but inert", async () => {
    renderField({ readOnly: true }, "https://cdn.example.com/a.webp");

    const trigger = screen.getByTestId("image-select-trigger");

    expect(trigger).not.toBeDisabled();
    expect(trigger).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByTestId("image-select-remove")).not.toBeInTheDocument();

    await userEvent.click(trigger);

    expect(screen.queryByTestId("image-picker")).not.toBeInTheDocument();
  });

  it("keeps the picker openable while the storage status is unknown", async () => {
    // F5 (Designer 2026-11-11): opening is read-only, so an unknown/late status
    // must not lock the field — only the write actions inside the dialog.
    mediaState.storageConfigured = undefined;

    renderField();

    const trigger = screen.getByTestId("image-select-trigger");

    expect(trigger).not.toBeDisabled();

    await userEvent.click(trigger);

    expect(await screen.findByTestId("image-picker")).toBeInTheDocument();
  });

  it("still opens the picker when storage is missing, and names the variables", async () => {
    mediaState.storageConfigured = false;
    mediaState.missingStorageKeys = ["S3_BUCKET"];

    renderField();

    const trigger = screen.getByTestId("image-select-trigger");

    expect(trigger).not.toBeDisabled();
    expect(
      screen.getByTestId("image-select-disabled-reason"),
    ).toHaveTextContent("S3_BUCKET");

    await userEvent.click(trigger);

    expect(await screen.findByTestId("image-picker")).toBeInTheDocument();
  });

  it("calls onBlur once focus leaves the field", () => {
    const onBlur = vi.fn();

    renderField({ onBlur });

    fireEvent.blur(screen.getByTestId("image-select-trigger"));

    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

describe("ImageSelect picker", () => {
  it("returns focus to the trigger after Escape (TASK-15.13)", async () => {
    renderField();

    const trigger = screen.getByTestId("image-select-trigger");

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

  it("applies the picked image once, on confirm", async () => {
    libraryState.items = [item("hero.webp"), item("banner.webp")];
    const { onChange } = renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-1"));

    // Looking at a tile must not touch the form value.
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(
      "https://cdn.example.com/banner.webp",
    );
    await waitFor(() => {
      expect(screen.queryByTestId("image-picker")).not.toBeInTheDocument();
    });
  });

  it("emits nothing when the picker is cancelled", async () => {
    libraryState.items = [item("hero.webp")];
    const { onChange } = renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-0"));
    await userEvent.click(screen.getByTestId("image-picker-cancel"));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps confirm disabled until something is selected", async () => {
    libraryState.items = [item("hero.webp")];
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.getByTestId("image-picker-confirm")).toBeDisabled();
  });

  it("strips the uuid prefix from the tile accessible name", async () => {
    libraryState.items = [
      item("4f1c2f2e-1111-4222-8333-444455556666-hero.webp"),
    ];
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.getByTestId("image-picker-tile-0")).toHaveAttribute(
      "aria-label",
      "hero.webp",
    );
  });

  it("filters loaded images by file name and reports no results", async () => {
    libraryState.items = [item("hero.webp"), item("summer-banner.webp")];
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.type(screen.getByTestId("image-picker-search"), "hero");

    expect(screen.getByTestId("image-picker-tile-0")).toBeInTheDocument();
    expect(screen.queryByTestId("image-picker-tile-1")).not.toBeInTheDocument();

    await userEvent.type(screen.getByTestId("image-picker-search"), "zzz");

    expect(screen.getByTestId("image-picker-no-results")).toBeInTheDocument();
  });

  it("keeps the load-more path while searching on pages with no match", async () => {
    libraryState.items = [item("hero.webp")];
    libraryState.hasNextPage = true;
    const fetchNextPage = vi.fn();
    libraryState.fetchNextPage = fetchNextPage;

    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.type(screen.getByTestId("image-picker-search"), "zzz");

    expect(screen.getByTestId("image-picker-no-results")).toBeInTheDocument();

    // The older page may hold the match, so "Tìm thêm" must stay reachable —
    // hiding it behind `filteredItems.length > 0` made page 2+ unsearchable.
    const loadMore = screen.getByTestId("image-picker-load-more");

    expect(loadMore).toHaveTextContent("Search more");

    await userEvent.click(loadMore);

    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  it("focuses the search box when the picker opens", async () => {
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.getByTestId("image-picker-search")).toHaveFocus();
  });

  it("offers a retry after a 5xx delete failure and keeps the image", async () => {
    const target = item("hero.webp");
    libraryState.items = [target];
    libraryState.deleteFailure = { kind: "unknown" };
    const deleteImage = vi.fn();
    libraryState.deleteImage = deleteImage;

    renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    expect(screen.getByTestId("image-delete-error")).toBeInTheDocument();
    expect(screen.getByTestId("image-picker-tile-0")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("image-delete-retry"));

    expect(deleteImage).toHaveBeenCalledWith(
      target.url,
      expect.objectContaining({ onDeleted: expect.any(Function) }),
    );
  });

  it("explains missing storage instead of a generic list failure", async () => {
    mediaState.storageConfigured = false;
    mediaState.missingStorageKeys = ["S3_BUCKET"];
    libraryState.isError = true;

    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.getByTestId("image-picker-error")).toHaveTextContent(
      "S3_BUCKET",
    );
    expect(screen.getByTestId("image-picker-error")).not.toHaveTextContent(
      "Could not load the library.",
    );
  });

  it("offers upload in the same row as the search, with no tabs", async () => {
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.queryByTestId("image-picker-tab-upload")).toBeNull();
    expect(screen.queryByTestId("image-picker-tab-library")).toBeNull();
    expect(screen.getByTestId("image-upload-pick")).toBeInTheDocument();
    expect(screen.getByTestId("image-upload-input")).toBeInTheDocument();
    expect(screen.getByTestId("image-picker-search")).toBeInTheDocument();
  });

  it("loads the next page when the sentinel scrolls into view", async () => {
    libraryState.items = [item("hero.webp")];
    libraryState.hasNextPage = true;
    const fetchNextPage = vi.fn();
    libraryState.fetchNextPage = fetchNextPage;

    const observers: { trigger: () => void }[] = [];
    class FakeIntersectionObserver {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        observers.push({
          trigger: () => callback([{ isIntersecting: true }]),
        });
      }

      observe(): void {
        observers.at(-1)?.trigger();
      }

      disconnect(): void {}

      unobserve(): void {}
    }

    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);

    try {
      renderField();

      await userEvent.click(screen.getByTestId("image-select-trigger"));

      await waitFor(() => {
        expect(fetchNextPage).toHaveBeenCalled();
      });
      // The manual button stays as the keyboard/a11y fallback.
      expect(screen.getByTestId("image-picker-load-more")).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows the empty state when the scope has no images", async () => {
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));

    expect(screen.getByTestId("image-picker-empty")).toBeInTheDocument();
  });

  it("deletes only after the confirm, and clears a value it pointed at", async () => {
    const target = item("hero.webp");
    libraryState.items = [target];
    const deleteImage = vi.fn(
      (_url: string, options?: { readonly onDeleted?: () => void }): void =>
        options?.onDeleted?.(),
    );
    libraryState.deleteImage = deleteImage;

    const { onChange } = renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    expect(deleteImage).not.toHaveBeenCalled();

    await userEvent.click(screen.getByTestId("image-delete-confirm"));

    expect(deleteImage).toHaveBeenCalledWith(
      target.url,
      expect.objectContaining({ onDeleted: expect.any(Function) }),
    );
    // The deleted object was the field value, so the field cannot keep it.
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("locks the cancel button while a delete is in flight", async () => {
    const target = item("hero.webp");
    libraryState.items = [target];

    const { rerenderField } = renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    // The mutation starts after the confirm; the dialog stays open on purpose.
    libraryState.isDeleting = true;
    libraryState.deletingUrl = target.url;
    rerenderField({});

    expect(screen.getByTestId("image-delete-cancel")).toBeDisabled();
  });

  it("keeps the image and names the records when the server says in use", async () => {
    const target = item("hero.webp");
    libraryState.items = [target];
    libraryState.deleteFailure = {
      kind: "in_use",
      usage: [
        {
          type: "product",
          table: "product_media",
          field: "url",
          id: "p1",
          label: "Áo thun basic",
        },
      ],
    };

    renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    // TASK-15.2b: the kind comes from `type`, the title from `label`.
    const rows = within(
      screen.getByTestId("image-delete-in-use"),
    ).getAllByTestId("image-delete-usage");

    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/Product\s*Áo thun basic/);
    expect(rows[0]).not.toHaveTextContent("product_media");
    expect(
      screen.queryByTestId("image-delete-confirm"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("image-picker-tile-0")).toBeInTheDocument();
  });

  it("names both banner slots when one URL feeds desktop and mobile", async () => {
    const target = item("hero.webp");
    libraryState.items = [target];
    libraryState.deleteFailure = {
      kind: "in_use",
      usage: [
        {
          type: "banner",
          table: "campaign_banners",
          field: "desktop_image_url",
          id: "b1",
          label: "Trang chủ",
        },
        {
          type: "banner",
          table: "campaign_banners",
          field: "mobile_image_url",
          id: "b1",
          label: "Trang chủ",
        },
      ],
    };

    renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    const block = screen.getByTestId("image-delete-in-use");
    const rows = within(block).getAllByTestId("image-delete-usage");

    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/Banner\s*Trang chủ\s*\(desktop\)/);
    expect(rows[1]).toHaveTextContent(/Banner\s*Trang chủ\s*\(mobile\)/);
  });

  it("keeps identical titles apart by naming all three entity kinds (TASK-15.2b)", async () => {
    const target = item("hero.webp");
    const label = "Bộ sưu tập hè";

    libraryState.items = [target];
    libraryState.deleteFailure = {
      kind: "in_use",
      usage: [
        {
          type: "product",
          table: "product_media",
          field: "url",
          id: "p1",
          label,
        },
        {
          type: "collection",
          table: "collections",
          field: "image_url",
          id: "c1",
          label,
        },
        {
          type: "banner",
          table: "campaign_banners",
          field: "desktop_image_url",
          id: "b1",
          label,
        },
      ],
    };

    renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    const block = screen.getByTestId("image-delete-in-use");
    const rows = within(block).getAllByTestId("image-delete-usage");

    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(new RegExp(`Product\\s*${label}`));
    expect(rows[1]).toHaveTextContent(new RegExp(`Collection\\s*${label}`));
    expect(rows[2]).toHaveTextContent(
      new RegExp(`Banner\\s*${label}\\s*\\(desktop\\)`),
    );
  });

  it("uploads a valid file, marks the row done and selects the URL", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/uploaded.webp");
    mediaState.upload = upload;
    const { onChange } = renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    fireEvent.change(screen.getByTestId("image-upload-input"), {
      target: { files: [imageFile()] },
    });

    // A successful upload switches back to the library with the new object
    // merged into the grid (it is not guaranteed to be on the first page).
    await waitFor(() => {
      expect(screen.getByTestId("image-picker-tile-0")).toHaveAttribute(
        "aria-label",
        "hero.png",
      );
    });
    expect(upload).toHaveBeenCalledTimes(1);
    // One action: the uploaded object is selected, so confirm is already live.
    expect(screen.getByTestId("image-picker-selection-0")).toBeInTheDocument();
    expect(screen.getByTestId("image-picker-confirm")).toBeEnabled();

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenCalledWith(
      "https://cdn.example.com/uploaded.webp",
    );
  });

  it("snapshots a live FileList before resetting the input (QC e2e regression)", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/uploaded.webp");
    mediaState.upload = upload;
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    const input = screen.getByTestId("image-upload-input");

    setLiveFileList(input, [imageFile()]);
    fireEvent.change(input);

    // With the bug, resetting `value` emptied the list the handler was about to
    // read, no presign happened and the grid stayed empty.
    await waitFor(() => {
      expect(screen.getByTestId("image-picker-tile-0")).toHaveAttribute(
        "aria-label",
        "hero.png",
      );
    });
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("states a failed upload and retries it from the row", async () => {
    const upload = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("403 from the presigned POST"))
      .mockResolvedValueOnce("https://cdn.example.com/retry.webp");
    mediaState.upload = upload;
    const { onChange } = renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    fireEvent.change(screen.getByTestId("image-upload-input"), {
      target: { files: [imageFile()] },
    });

    await waitFor(() => {
      expect(screen.getByTestId("image-upload-row-0")).toHaveTextContent(
        "Upload failed",
      );
    });

    await userEvent.click(screen.getByTestId("image-upload-retry-0"));

    // The pending tile becomes a real grid tile on success (and is selected).
    await waitFor(() => {
      expect(screen.getByTestId("image-picker-confirm")).toBeEnabled();
    });
    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenCalledWith("https://cdn.example.com/retry.webp");
  });

  it("revokes preview object URLs when the picker unmounts", async () => {
    const create = vi.fn(() => "blob:preview");
    const revoke = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;

    Object.assign(URL, {
      createObjectURL: create,
      revokeObjectURL: revoke,
    });
    // Never resolves, so the row (and its blob preview) is still alive at unmount.
    mediaState.upload = vi.fn(() => new Promise<string>(() => {}));

    try {
      const { unmount } = renderField();

      await userEvent.click(screen.getByTestId("image-select-trigger"));
      fireEvent.change(screen.getByTestId("image-upload-input"), {
        target: { files: [imageFile()] },
      });

      await waitFor(() => {
        expect(create).toHaveBeenCalled();
      });

      unmount();

      expect(revoke).toHaveBeenCalledWith("blob:preview");
    } finally {
      Object.assign(URL, {
        createObjectURL: originalCreate,
        revokeObjectURL: originalRevoke,
      });
    }
  });

  it("rejects an unsupported file before calling the upload seam", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/x.webp");
    mediaState.upload = upload;
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    fireEvent.change(screen.getByTestId("image-upload-input"), {
      target: { files: [imageFile("vector.svg", "image/svg+xml")] },
    });

    expect(screen.getByTestId("image-upload-row-0")).toHaveTextContent(
      "Unsupported format — JPEG, PNG, WebP only",
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it("rejects a file over the size limit before calling the upload seam", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/x.webp");
    mediaState.upload = upload;
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    fireEvent.change(screen.getByTestId("image-upload-input"), {
      target: {
        files: [imageFile("huge.png", "image/png", MAX_UPLOAD_BYTES + 1)],
      },
    });

    expect(screen.getByTestId("image-upload-row-0")).toHaveTextContent(
      "Image is larger than 10MB",
    );
    expect(upload).not.toHaveBeenCalled();
  });
});
