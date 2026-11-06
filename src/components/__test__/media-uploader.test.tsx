import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MediaUploader } from "../media/media-uploader";

const t = (key: string): string => key;

const imageFile = (name = "hero.png"): File =>
  new File([new Uint8Array([1])], name, { type: "image/png" });

const renderUploader = (
  handlers: { onUpload?: (file: File) => Promise<string> } = {},
): ReturnType<typeof render> =>
  render(
    <MediaUploader
      items={[]}
      t={t}
      onFiles={vi.fn()}
      onRemove={vi.fn()}
      onUpload={handlers.onUpload ?? (async () => "https://cdn/x.png")}
    />,
  );

const drop = (file: File): void => {
  fireEvent.change(screen.getByLabelText("media.input"), {
    target: { files: [file] },
  });
};

/**
 * Debt 24: `handleFiles` used to be `try/finally` with no `catch`, so a rejected
 * upload produced an unhandled rejection and **nothing** on screen — the
 * spinner stopped and the image simply did not appear.
 */

describe("MediaUploader upload feedback", () => {
  it("states a failed upload instead of failing silently", async () => {
    const onUpload = vi.fn(async () => {
      throw new Error("403 from the presigned POST");
    });

    renderUploader({ onUpload });

    drop(imageFile());

    const alert = await screen.findByTestId("media-upload-error");

    expect(alert).toHaveTextContent("media.upload_failed");
    expect(onUpload).toHaveBeenCalledTimes(1);
  });

  it("leaves the dropzone usable again after the failure", async () => {
    const onUpload = vi.fn(async () => {
      throw new Error("boom");
    });

    renderUploader({ onUpload });

    drop(imageFile());

    await screen.findByTestId("media-upload-error");

    // The upload flag is cleared in `finally`: a stuck spinner would be the
    // other half of the same silent failure.
    expect(screen.getByTestId("media-add")).not.toBeDisabled();
    expect(screen.getByTestId("media-add")).toHaveTextContent("media.add");
  });

  it("clears the message when the user dismisses it", async () => {
    const user = userEvent.setup();
    const onUpload = vi.fn(async () => {
      throw new Error("boom");
    });

    renderUploader({ onUpload });

    drop(imageFile());
    await screen.findByTestId("media-upload-error");

    await user.click(screen.getByRole("button", { name: "media.dismiss" }));

    await waitFor(() => {
      expect(screen.queryByTestId("media-upload-error")).toBeNull();
    });
  });

  it("hands the stored URL back to the form that owns the list (BUG-4)", async () => {
    const onUploaded = vi.fn();

    render(
      <MediaUploader
        items={[]}
        t={t}
        onFiles={vi.fn()}
        onRemove={vi.fn()}
        onUpload={async () => "https://cdn.example/a.webp"}
        onUploaded={onUploaded}
      />,
    );

    const file = imageFile();

    drop(file);

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith(
        file,
        "https://cdn.example/a.webp",
      );
    });
  });

  it("shows an optimistic tile while the file is in flight, then clears it", async () => {
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: () => "blob:preview",
      revokeObjectURL: vi.fn(),
    });

    let resolveUpload: (url: string) => void = () => {};
    const onUpload = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveUpload = resolve;
        }),
    );

    render(
      <MediaUploader
        items={[]}
        t={t}
        onFiles={vi.fn()}
        onRemove={vi.fn()}
        onUpload={onUpload}
        onUploaded={vi.fn()}
      />,
    );

    drop(imageFile());

    expect(await screen.findByTestId("media-pending")).toBeInTheDocument();
    expect(screen.getByTestId("media-pending-item")).toBeInTheDocument();

    resolveUpload("https://cdn.example/a.webp");

    await waitFor(() => {
      expect(screen.queryByTestId("media-pending")).toBeNull();
    });

    vi.unstubAllGlobals();
  });

  it("releases the local preview once the stored URL arrives", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: () => "blob:preview",
      revokeObjectURL,
    });

    renderUploader({ onUpload: async () => "https://cdn.example/a.webp" });

    drop(imageFile());

    await waitFor(() => {
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview");
    });

    vi.unstubAllGlobals();
  });

  it("releases the local preview when the upload fails", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: () => "blob:preview",
      revokeObjectURL,
    });

    renderUploader({
      onUpload: async () => {
        throw new Error("boom");
      },
    });

    drop(imageFile());
    await screen.findByTestId("media-upload-error");

    // The tile is thrown away on failure, so its blob goes with it: an orphaned
    // blob URL is what the unmount cleanup would otherwise paper over for the
    // whole life of the page.
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview");

    vi.unstubAllGlobals();
  });

  it("releases the preview of an upload still in flight when it unmounts", async () => {
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: () => "blob:preview",
      revokeObjectURL,
    });

    const { unmount } = render(
      <MediaUploader
        items={[]}
        t={t}
        onFiles={vi.fn()}
        onRemove={vi.fn()}
        onUpload={() => new Promise<string>(() => {})}
        onUploaded={vi.fn()}
      />,
    );

    drop(imageFile());
    await screen.findByTestId("media-pending");

    // Navigating away mid-upload is the case no handler of ours covers: the
    // file may still arrive, but the component that owns the tile is gone.
    unmount();

    expect(revokeObjectURL).toHaveBeenCalledWith("blob:preview");

    vi.unstubAllGlobals();
  });

  it("shows no error when the upload succeeds", async () => {
    const onUpload = vi.fn(async () => "https://cdn/hero.webp");

    renderUploader({ onUpload });

    drop(imageFile());

    await waitFor(() => {
      expect(onUpload).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByTestId("media-upload-error")).toBeNull();
  });
});
