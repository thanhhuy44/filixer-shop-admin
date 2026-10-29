import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignInForm } from "../components/sign-in-form";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  signInEmail: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { email: mocks.signInEmail } },
}));

const t = (key: string): string => key;

const fillAndSubmit = async (): Promise<void> => {
  const user = userEvent.setup();

  await user.type(screen.getByTestId("sign-in-email"), "owner@filixer.uk");
  await user.type(screen.getByTestId("sign-in-password"), "correct-horse-1");
  await user.click(screen.getByTestId("sign-in-submit"));
};

describe("SignInForm", () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.signInEmail.mockReset();
  });

  it("renders labelled email and password inputs", () => {
    render(<SignInForm t={t} />);

    expect(screen.getByLabelText("auth.email")).toHaveAttribute(
      "autocomplete",
      "email",
    );
    expect(screen.getByLabelText("auth.password")).toHaveAttribute(
      "type",
      "password",
    );
  });

  it("navigates to the dashboard on a successful sign-in", async () => {
    mocks.signInEmail.mockResolvedValue({ data: { user: {} }, error: null });
    render(<SignInForm t={t} />);

    await fillAndSubmit();

    await waitFor(() => {
      expect(mocks.navigate).toHaveBeenCalledWith({ to: "/admin" });
    });
  });

  it("shows the credential copy when the server rejects the password", async () => {
    mocks.signInEmail.mockResolvedValue({
      data: null,
      error: { code: "INVALID_EMAIL_OR_PASSWORD", status: 401 },
    });
    render(<SignInForm t={t} />);

    await fillAndSubmit();

    expect(await screen.findByTestId("sign-in-error")).toHaveTextContent(
      "auth.error_invalid",
    );
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("shows the connection copy when the request throws", async () => {
    mocks.signInEmail.mockRejectedValue(new Error("ECONNREFUSED"));
    render(<SignInForm t={t} />);

    await fillAndSubmit();

    expect(await screen.findByTestId("sign-in-error")).toHaveTextContent(
      "auth.error_unreachable",
    );
  });

  it("blocks submit on a short password without calling the server", async () => {
    render(<SignInForm t={t} />);

    const user = userEvent.setup();
    await user.type(screen.getByTestId("sign-in-email"), "owner@filixer.uk");
    await user.type(screen.getByTestId("sign-in-password"), "short");
    await user.click(screen.getByTestId("sign-in-submit"));

    expect(
      await screen.findByText("auth.password_invalid"),
    ).toBeInTheDocument();
    expect(mocks.signInEmail).not.toHaveBeenCalled();
  });
});
