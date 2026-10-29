import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LocaleProvider } from "@/i18n/context";

import { SignInPage } from "../components/sign-in-page";

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: { signIn: { email: vi.fn() } },
}));

describe("SignInPage", () => {
  it("is the auth-required state the guard redirects to", () => {
    render(
      <LocaleProvider initialLocale="en">
        <SignInPage />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("auth-required")).toBeInTheDocument();
    expect(screen.getByText("Sign in to continue")).toBeInTheDocument();
    expect(screen.queryByTestId("forbidden-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("backend-error")).not.toBeInTheDocument();
  });

  it("offers the credentials form and nothing else (invite-only staff)", () => {
    render(
      <LocaleProvider initialLocale="en">
        <SignInPage />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("sign-in-email")).toBeInTheDocument();
    expect(screen.getByTestId("sign-in-password")).toBeInTheDocument();
    expect(screen.getByTestId("sign-in-submit")).toHaveTextContent("Sign in");
    expect(screen.queryByTestId("sign-in-signup")).not.toBeInTheDocument();
  });

  it("renders Vietnamese copy under the default locale", () => {
    render(
      <LocaleProvider>
        <SignInPage />
      </LocaleProvider>,
    );

    expect(screen.getByText("Đăng nhập để tiếp tục")).toBeInTheDocument();
  });
});
