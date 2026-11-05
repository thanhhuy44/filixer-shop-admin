import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { InlineAlert } from "../inline-alert";

describe("InlineAlert", () => {
  it("announces an error immediately and information politely", () => {
    const { rerender } = render(<InlineAlert message="Upload failed" />);

    // role=alert is read at once; role=status waits for a pause. The difference
    // matters for an action the user just took versus a hint.
    expect(screen.getByRole("alert")).toHaveTextContent("Upload failed");

    rerender(<InlineAlert message="Heads up" tone="info" />);

    expect(screen.getByRole("status")).toHaveTextContent("Heads up");
  });

  it("uses the semantic error tokens, not raw palette classes", () => {
    render(<InlineAlert message="Boom" testId="alert" />);

    const alert = screen.getByTestId("alert");

    expect(alert).toHaveAttribute("data-tone", "error");
    expect(alert.className).toContain("border-destructive/40");
    expect(alert.className).toContain("bg-destructive-soft");
    expect(alert.className).not.toMatch(/\b(red|amber|slate)-\d{2,3}\b/);
  });

  it("offers a dismiss control only when it can act", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();

    const { rerender } = render(<InlineAlert message="Boom" testId="alert" />);

    expect(screen.queryByRole("button")).toBeNull();

    rerender(
      <InlineAlert
        message="Boom"
        testId="alert"
        dismissLabel="Dismiss"
        onDismiss={onDismiss}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
