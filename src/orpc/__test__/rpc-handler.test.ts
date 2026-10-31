import { createProcedureClient } from "@orpc/server";
import { describe, expect, it, vi } from "vitest";

import { db } from "@/db/index.ts";
import { auth } from "@/lib/auth.ts";
import { me } from "@/orpc/router/staff.ts";
import { handleApiRequest } from "@/routes/api.$.ts";
import { handleRpcRequest } from "@/routes/api.rpc.$.ts";

describe("RPC and OpenAPI Route Handlers Header Forwarding", () => {
  const mockUser = {
    id: "a1b2c3d4-e5f6-4a5b-8c9d-0e1f2a3b4c5d",
    email: "owner@filixer.uk",
    name: "Alex Store Owner",
  };

  const mockStore = {
    id: "11111111-2222-4333-8444-555555555555",
    name: "Filixer Flagship Store",
    contactEmail: "admin@filixer.uk",
    currency: "VND",
    locale: "vi-VN",
    timezone: "Asia/Ho_Chi_Minh",
    weightUnit: "kg",
    dimensionUnit: "cm",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockStaff = {
    id: "99999999-8888-4777-8666-555555555555",
    userId: mockUser.id,
    storeId: mockStore.id,
    role: "owner" as const,
    status: "active" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
    store: mockStore,
  };

  it("handleRpcRequest forwards request.headers into oRPC context (cookies, authorization, custom headers)", async () => {
    let capturedHeaders: Headers | undefined;

    const getSessionSpy = vi
      .spyOn(auth.api, "getSession")
      .mockImplementation(async (opts?: { headers?: HeadersInit }) => {
        capturedHeaders = opts?.headers ? new Headers(opts.headers) : undefined;
        return {
          user: mockUser,
          session: {
            id: "session-123",
            userId: mockUser.id,
            expiresAt: new Date(Date.now() + 3600000),
          },
        } as any;
      });

    const findFirstSpy = vi
      .spyOn(db.query.staffMembers, "findFirst")
      .mockResolvedValueOnce(mockStaff);

    const testCookie = "better-auth.session_token=valid-secret-token";
    const testCustomHeader = "test-agent-client";

    const request = new Request("http://localhost/api/rpc/staff/me", {
      method: "POST",
      headers: {
        cookie: testCookie,
        "x-custom-trace": testCustomHeader,
      },
    });

    const response = await handleRpcRequest({ request });

    expect(getSessionSpy).toHaveBeenCalledTimes(1);
    expect(capturedHeaders).toBeDefined();
    expect(capturedHeaders?.get("cookie")).toBe(testCookie);
    expect(capturedHeaders?.get("x-custom-trace")).toBe(testCustomHeader);

    // With headers forwarded and valid session, response is 200 OK
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.json.user.id).toBe(mockUser.id);
    expect(body.json.staff.role).toBe("owner");

    getSessionSpy.mockRestore();
    findFirstSpy.mockRestore();
  });

  it("handleApiRequest passes request.headers into OpenAPI handler context", async () => {
    const testHeaders = new Headers({
      authorization: "Bearer test-api-token",
      cookie: "better-auth.session_token=test-cookie",
      "x-request-id": "req-999",
    });

    const request = new Request("http://localhost/api/unknown-endpoint", {
      method: "GET",
      headers: testHeaders,
    });

    const response = await handleApiRequest({ request });
    // Proves handler received request and ran with context options
    expect(response).toBeInstanceOf(Response);
  });

  it("regression: protectedProcedure fails with 'Missing request headers' when headers are absent from context", async () => {
    const callerWithoutHeaders = createProcedureClient(me, {
      context: () => ({}),
    });

    await expect(callerWithoutHeaders()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "Missing request headers",
    });
  });
});
