/**
 * OpenAPI reference contract — TASK-16.3.
 *
 * The document at `/api/spec.json` and the Scalar page at `/api` are a public
 * contract: a client reads the auth schemes here before it can call anything.
 * So this test asserts the document **the route actually serves** (the exported
 * `openApiSpecGenerateOptions`, not a copy) rather than a hand-written fixture:
 * title/version, both real security schemes, the paths that must be there, and
 * the template leftovers that must not.
 *
 * Response **bodies** are not asserted here. The reference plugin answers with a
 * `File` body, and jsdom (the test environment the repo runs in) cannot consume
 * a `File` through its `Response` — it yields "[object File]". The real HTTP
 * contract is verified on the production build instead (`bun run build` +
 * preview server, `curl /api` and `/api/spec.json`), as TASK-16.3 requires.
 */
import { OpenAPIGenerator } from "@orpc/openapi";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { describe, expect, it } from "vitest";

import router from "@/orpc/router/index.ts";
import {
  handleApiRequest,
  openApiSpecGenerateOptions,
} from "@/routes/api.$.ts";
import { handleRpcRequest } from "@/routes/api.rpc.$.ts";

import packageJson from "../../../package.json";

const generateSpec = (): Promise<Record<string, unknown>> =>
  new OpenAPIGenerator({
    schemaConverters: [new ZodToJsonSchemaConverter()],
  }).generate(router, openApiSpecGenerateOptions);

type Spec = {
  readonly openapi: string;
  readonly info: { title: string; version: string; description: string };
  readonly servers: ReadonlyArray<{ url: string; description?: string }>;
  readonly security: ReadonlyArray<Record<string, readonly string[]>>;
  readonly paths: Record<string, unknown>;
  readonly components: {
    securitySchemes: Record<
      string,
      { type: string; in?: string; name?: string; description?: string }
    >;
  };
};

describe("OpenAPI document (/api/spec.json)", () => {
  it("is OpenAPI 3.1 and carries the product identity", async () => {
    const spec = (await generateSpec()) as unknown as Spec;

    expect(spec.openapi).toMatch(/^3\.1\./);
    expect(spec.info.title).toBe("Shop Admin API");
    expect(spec.info.version).toBe(packageJson.version);
    // The version must come from package.json, so that file needs a real one.
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(spec.info.description.length).toBeGreaterThan(200);
    expect(spec.info.description).toContain("/api/rpc");
  });

  it("lists the dev and production servers under the /api prefix", async () => {
    const spec = (await generateSpec()) as unknown as Spec;

    expect(spec.servers).toEqual([
      expect.objectContaining({ url: "http://localhost:3000/api" }),
      expect.objectContaining({ url: "https://shop-admin.filixer.uk/api" }),
    ]);
  });

  it("documents exactly the two real auth schemes", async () => {
    const spec = (await generateSpec()) as unknown as Spec;
    const schemes = spec.components.securitySchemes;

    expect(Object.keys(schemes).sort()).toEqual([
      "sessionCookie",
      "storefrontKey",
    ]);
    expect(schemes.sessionCookie).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "better-auth.session_token",
    });
    expect(schemes.storefrontKey).toMatchObject({
      type: "apiKey",
      in: "header",
      name: "x-storefront-key",
    });

    // Each scheme says which procedure groups it covers, and that it is the
    // other side's scheme that does not apply.
    expect(schemes.sessionCookie.description).toContain("`products`");
    expect(schemes.sessionCookie.description).toContain(
      "Not accepted by storefront procedures",
    );
    expect(schemes.storefrontKey.description).toContain(
      "storefront/catalog/list",
    );
    expect(schemes.storefrontKey.description).toContain(
      "not accepted by admin procedures",
    );

    // A caller sends one or the other; there is no dummy bearer token.
    expect(spec.security).toEqual([
      { sessionCookie: [] },
      { storefrontKey: [] },
    ]);
  });

  it("documents the real procedures and none of the template leftovers", async () => {
    const spec = (await generateSpec()) as unknown as Spec;
    const paths = Object.keys(spec.paths);

    expect(paths).toEqual(
      expect.arrayContaining([
        "/products/list",
        "/collections/list",
        "/orders/list",
        "/staff/me",
        "/storefront/catalog/list",
        "/storefront/collections/bySlug",
      ]),
    );

    // The template's todo router is still mounted on /api/rpc but is not part
    // of this product; the document must not advertise it.
    expect(paths).not.toContain("/listTodos");
    expect(paths).not.toContain("/addTodo");

    const serialized = JSON.stringify(spec);
    for (const leftover of [
      "TanStack ORPC Playground",
      "Playground",
      "Todo",
      "UndefinedError",
      "default-token",
      "bearerAuth",
    ]) {
      expect(serialized).not.toContain(leftover);
    }
  });
});

describe("route wiring", () => {
  it("answers on the docs page and on the spec", async () => {
    const docs = await handleApiRequest({
      request: new Request("http://localhost/api"),
    });
    expect(docs.status).toBe(200);

    const spec = await handleApiRequest({
      request: new Request("http://localhost/api/spec.json"),
    });
    expect(spec.status).toBe(200);
  });

  it("keeps returning 404 outside the docs routes", async () => {
    const res = await handleApiRequest({
      request: new Request("http://localhost/api/nope"),
    });

    expect(res.status).toBe(404);
  });

  it("leaves /api/rpc to its own catch-all, which still dispatches", async () => {
    // The OpenAPI handler owns /api only; /api/rpc is a separate route.
    const viaOpenApi = await handleApiRequest({
      request: new Request("http://localhost/api/rpc/listTodos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    });
    expect(viaOpenApi.status).toBe(404);

    // A procedure that needs no database proves the RPC route still dispatches.
    const viaRpc = await handleRpcRequest({
      request: new Request("http://localhost/api/rpc/listTodos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    });
    expect(viaRpc.status).not.toBe(404);
  });
});
