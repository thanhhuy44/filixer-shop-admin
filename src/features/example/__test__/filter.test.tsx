import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Filter } from "../filter";

type SearchParams = {
  search?: string;
  status: "active" | "draft";
};

const mocks = vi.hoisted(() => {
  const searchParams: SearchParams = { search: "", status: "active" };

  return { navigate: vi.fn(), searchParams };
});

vi.mock("@tanstack/react-router", () => ({
  useSearch: () => mocks.searchParams,
  useNavigate: () => mocks.navigate,
}));

describe("Filter", () => {
  beforeEach(() => {
    vi.useRealTimers();
    mocks.navigate.mockReset();
    mocks.searchParams = { search: "", status: "active" };
  });

  it("renders the current URL values", () => {
    mocks.searchParams = { search: "phone", status: "draft" };

    render(<Filter />);

    expect(screen.getByLabelText("Search")).toHaveValue("phone");
    expect(screen.getByText("Draft")).toBeInTheDocument();
  });

  it("debounces typing into the URL search param", () => {
    vi.useFakeTimers();

    render(<Filter />);

    fireEvent.change(screen.getByLabelText("Search"), {
      target: { value: "phone" },
    });

    expect(mocks.navigate).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(mocks.navigate).toHaveBeenCalledTimes(1);

    const options = mocks.navigate.mock.calls[0][0];
    expect(options.replace).toBe(true);
    expect(options.search({ search: "", status: "active" })).toEqual({
      search: "phone",
      status: "active",
    });
  });

  it("writes the selected status to the URL", async () => {
    const user = userEvent.setup();

    render(<Filter />);

    await user.click(screen.getByRole("combobox", { name: "Status" }));
    await user.click(await screen.findByRole("option", { name: "Draft" }));

    expect(mocks.navigate).toHaveBeenCalledTimes(1);

    const options = mocks.navigate.mock.calls[0][0];
    expect(options.search({ search: "", status: "active" })).toEqual({
      search: "",
      status: "draft",
    });
  });
});
