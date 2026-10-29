import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BackendErrorCard } from "../components/backend-error-card";

const t = (key: string): string => key;

describe("BackendErrorCard", () => {
  it("is the dedicated backend-error surface, not the 403 card", () => {
    render(<BackendErrorCard t={t} isRetrying={false} onRetry={vi.fn()} />);

    expect(screen.getByTestId("backend-error")).toBeInTheDocument();
    expect(screen.queryByTestId("forbidden-card")).not.toBeInTheDocument();
    expect(screen.getByText("error.backend_title")).toBeInTheDocument();
  });

  it("retries through the button (a real handler, not a decoration)", () => {
    const onRetry = vi.fn();
    render(<BackendErrorCard t={t} isRetrying={false} onRetry={onRetry} />);

    const retry = screen.getByTestId("backend-error-retry");
    expect(retry).toHaveTextContent("error.retry");
    retry.click();

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("disables retry and says so while a retry is in flight", () => {
    render(<BackendErrorCard t={t} isRetrying onRetry={vi.fn()} />);

    const retry = screen.getByTestId("backend-error-retry");

    expect(retry).toBeDisabled();
    expect(retry).toHaveTextContent("error.retrying");
  });
});
