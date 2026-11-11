import { useState } from "react";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";
import { MAX_UPLOAD_BYTES } from "@/lib/media";

import { ImageSelect } from "../media/image-select";
import type { ImageSelectProps } from "../media/image-select";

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

interface HarnessProps extends Partial<ImageSelectProps> {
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

const renderField = (
  props: Partial<ImageSelectProps> = {},
  initial: string | null = null,
) => {
  const onChange = vi.fn();
  const view = render(
    <LocaleProvider initialLocale="en">
      <Harness initial={initial} onChangeSpy={onChange} {...props} />
    </LocaleProvider>,
  );

  return { ...view, onChange };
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

  it("fails closed while the storage status is still loading", () => {
    mediaState.storageConfigured = undefined;

    renderField();

    expect(screen.getByTestId("image-select-trigger")).toBeDisabled();
  });

  it("names the missing storage variables when storage is not configured", () => {
    mediaState.storageConfigured = false;
    mediaState.missingStorageKeys = ["S3_BUCKET"];

    renderField();

    expect(screen.getByTestId("image-select-trigger")).toBeDisabled();
    expect(
      screen.getByTestId("image-select-disabled-reason"),
    ).toHaveTextContent("S3_BUCKET");
  });

  it("calls onBlur once focus leaves the field", () => {
    const onBlur = vi.fn();

    renderField({ onBlur });

    fireEvent.blur(screen.getByTestId("image-select-trigger"));

    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

describe("ImageSelect picker", () => {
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
          label: "Sản phẩm · Áo thun basic",
        },
      ],
    };

    renderField({}, target.url);

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tile-delete-0"));

    expect(screen.getByTestId("image-delete-in-use")).toHaveTextContent(
      "Sản phẩm · Áo thun basic",
    );
    expect(
      screen.queryByTestId("image-delete-confirm"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("image-picker-tile-0")).toBeInTheDocument();
  });

  it("uploads a valid file, marks the row done and selects the URL", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/uploaded.webp");
    mediaState.upload = upload;
    const { onChange } = renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tab-upload"));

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

    await userEvent.click(screen.getByTestId("image-picker-confirm"));

    expect(onChange).toHaveBeenCalledWith(
      "https://cdn.example.com/uploaded.webp",
    );
  });

  it("rejects an unsupported file before calling the upload seam", async () => {
    const upload = vi.fn(async () => "https://cdn.example.com/x.webp");
    mediaState.upload = upload;
    renderField();

    await userEvent.click(screen.getByTestId("image-select-trigger"));
    await userEvent.click(screen.getByTestId("image-picker-tab-upload"));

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
    await userEvent.click(screen.getByTestId("image-picker-tab-upload"));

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
