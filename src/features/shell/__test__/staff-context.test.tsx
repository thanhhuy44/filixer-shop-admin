import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { can, StaffProvider, useStaff } from "../staff-context";

const Consumer = (): string => {
  const staff = useStaff();

  return `${staff.role}:${staff.permissions.join(",")}`;
};

describe("staff context", () => {
  it("exposes the role and permissions the guard resolved", () => {
    render(
      <StaffProvider
        value={{
          role: "manager",
          permissions: ["collections:read", "collections:write"],
          isStub: false,
        }}
      >
        <Consumer />
      </StaffProvider>,
    );

    expect(
      screen.getByText("manager:collections:read,collections:write"),
    ).toBeInTheDocument();
  });

  it("checks capabilities by permission string, not by role name", () => {
    expect(
      can({ permissions: ["collections:write"] }, "collections:write"),
    ).toBe(true);
    expect(
      can({ permissions: ["collections:read"] }, "collections:write"),
    ).toBe(false);
    expect(can({ permissions: [] }, "collections:write")).toBe(false);
  });
});
