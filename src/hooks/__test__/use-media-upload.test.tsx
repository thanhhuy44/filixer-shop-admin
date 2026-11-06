import type { ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createTestQueryClient } from "@/test/utils";

const getStorageStatus = vi.fn();
const generateMediaPresignedUrl = vi.fn();

vi.mock("@/orpc/client", () => ({
  orpc: {
    media: {
      getStorageStatus: {
        queryOptions: () => ({
          queryKey: ["media", "getStorageStatus"],
          queryFn: getStorageStatus,
        }),
      },
    },
  },
  client: {
    media: { generateMediaPresignedUrl },
  },
}));

const { useMediaUpload } = await import("@/hooks/use-media-upload");

/**
 * `useMediaUpload` is the only place that asks the server whether uploads are
 * possible. QC's #174 finding was that `media.getStorageStatus` existed but
 * nobody called it, so a missing `S3_*` variable still let the operator fill in
 * the whole form and take a 500 on submit. These tests fix that failure mode at
 * the seam: the procedure must be queried, and the upload seam must be absent
 * unless the answer is `configured: true`.
 */
const Probe = (): ReactNode => {
  const { upload, storageConfigured, missingStorageKeys } = useMediaUpload();

  return (
    <div>
      <span data-testid="configured">{String(storageConfigured)}</span>
      <span data-testid="missing">{missingStorageKeys.join(",")}</span>
      <span data-testid="has-upload">{String(upload !== undefined)}</span>
    </div>
  );
};

const renderProbe = (): ReturnType<typeof render> =>
  render(<Probe />, {
    wrapper: ({ children }: { children: ReactNode }): ReactNode => (
      <QueryClientProvider client={createTestQueryClient()}>
        {children}
      </QueryClientProvider>
    ),
  });

describe("useMediaUpload", () => {
  beforeEach(() => {
    getStorageStatus.mockReset();
    generateMediaPresignedUrl.mockReset();
  });

  it("asks the server for the storage status before offering an upload seam", async () => {
    getStorageStatus.mockResolvedValue({ configured: true, missing: [] });

    renderProbe();

    await waitFor(() => {
      expect(screen.getByTestId("has-upload")).toHaveTextContent("true");
    });
    // The whole point of the wire: the procedure is really called.
    expect(getStorageStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("configured")).toHaveTextContent("true");
    expect(screen.getByTestId("missing")).toHaveTextContent("");
  });

  it("withholds the seam and names the missing keys when storage is unconfigured", async () => {
    getStorageStatus.mockResolvedValue({
      configured: false,
      missing: ["S3_BUCKET", "S3_ACCESS_KEY_ID"],
    });

    renderProbe();

    await waitFor(() => {
      expect(screen.getByTestId("configured")).toHaveTextContent("false");
    });
    // "unknown" and "unconfigured" both withhold the seam, so wait on the
    // resolved answer rather than on the seam itself.
    expect(screen.getByTestId("has-upload")).toHaveTextContent("false");
    // Key names only — never values.
    expect(screen.getByTestId("missing")).toHaveTextContent(
      "S3_BUCKET,S3_ACCESS_KEY_ID",
    );
  });

  it("fails closed while the status is still unknown", () => {
    getStorageStatus.mockReturnValue(new Promise(() => {}));

    renderProbe();

    expect(screen.getByTestId("has-upload")).toHaveTextContent("false");
    expect(screen.getByTestId("configured")).toHaveTextContent("undefined");
  });
});
