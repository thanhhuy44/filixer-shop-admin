import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ForbiddenCard } from "../components/forbidden-card";

const t = (key: string): string => key;

describe("ForbiddenCard", () => {
  it("tells the user which module their role cannot open", () => {
    render(<ForbiddenCard moduleLabel="nav.settings" t={t} />);

    const alert = screen.getByRole("alert");

    expect(alert).toBeInTheDocument();
    expect(screen.getByText("shell.forbidden_title")).toBeInTheDocument();
    expect(screen.getByText("nav.settings")).toBeInTheDocument();
  });

  it("offers a way back when a handler is provided", async () => {
    const onBack = vi.fn();

    render(
      <ForbiddenCard moduleLabel="nav.audit_logs" t={t} onBack={onBack} />,
    );
    screen.getByRole("button", { name: "shell.forbidden_back" }).click();

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("hides the back action when there is nowhere to go", () => {
    render(<ForbiddenCard moduleLabel="nav.settings" t={t} />);

    expect(
      screen.queryByRole("button", { name: "shell.forbidden_back" }),
    ).not.toBeInTheDocument();
  });
});
