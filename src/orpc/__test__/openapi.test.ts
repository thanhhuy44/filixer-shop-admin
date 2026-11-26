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
 * TASK-16.4: security is asserted **per operation**, not just at the top level.
 * The generator writes an operation's own `security` over the top-level array
 * (measured, not assumed), so a per-procedure annotation is what makes Scalar
 * preselect the one scheme that path accepts. The invariant below is the guard:
 * every operation states exactly one scheme and none inherits the OR pair.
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
  storefrontOpenApiSpecGenerateOptions,
} from "@/routes/api.$.ts";
import { handleRpcRequest } from "@/routes/api.rpc.$.ts";

import packageJson from "../../../package.json";

const generateSpec = (): Promise<Record<string, unknown>> =>
  new OpenAPIGenerator({
    schemaConverters: [new ZodToJsonSchemaConverter()],
  }).generate(router, openApiSpecGenerateOptions);

/**
 * The storefront document, generated from the options the route hands to its
 * second reference plugin (TASK-17.1). Same router, different `filter` and
 * `securitySchemes`, so this is the document `/api/swagger/spec.json` serves.
 */
const generateStorefrontSpec = (): Promise<Record<string, unknown>> =>
  new OpenAPIGenerator({
    schemaConverters: [new ZodToJsonSchemaConverter()],
  }).generate(router, storefrontOpenApiSpecGenerateOptions);

/** One operation as the generator emits it; `security` is per operation. */
type OperationObject = {
  readonly security?: ReadonlyArray<Record<string, readonly string[]>>;
};

type SpecOperation = {
  readonly path: string;
  readonly method: string;
  readonly security: OperationObject["security"];
};

const STOREFRONT_PATHS = [
  "/storefront/catalog/list",
  "/storefront/catalog/bySlug",
  "/storefront/collections/list",
  "/storefront/collections/bySlug",
] as const;

/**
 * Every procedure the router exposes over REST. A deliberate canary: adding or
 * removing a procedure updates this number, so the security invariant below
 * cannot quietly stop covering a path.
 */
const EXPECTED_OPERATION_COUNT = 161;

/** The band 12 shape: one array that let a caller send either scheme. */
const SECURITY_OR_PAIR = [{ sessionCookie: [] }, { storefrontKey: [] }];

const specOperations = (spec: Spec): ReadonlyArray<SpecOperation> =>
  Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.entries(item as Record<string, OperationObject>).map(
      ([method, operation]) => ({
        path,
        method,
        security: operation.security,
      }),
    ),
  );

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

    // No top-level OR: each operation names the single scheme it accepts, so
    // Scalar preselects the right one (TASK-16.4). There is no dummy token.
    expect(spec.security).toBeUndefined();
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

describe("per-operation security (TASK-16.4)", () => {
  it("states exactly one scheme on every operation and never the OR pair", async () => {
    const spec = (await generateSpec()) as unknown as Spec;
    const operations = specOperations(spec);

    // Same document size as TASK-16.3 measured: this task changes the shape of
    // `security`, not the set of procedures.
    expect(operations).toHaveLength(EXPECTED_OPERATION_COUNT);

    for (const { path, method, security } of operations) {
      const label = `${method.toUpperCase()} ${path}`;

      expect(security, label).toBeDefined();

      const [first, ...rest] = security ?? [];
      // One scheme, never the `[{sessionCookie},{storefrontKey}]` pair that let
      // Scalar preselect the wrong one on storefront paths.
      expect(rest, label).toHaveLength(0);
      expect(first, label).toBeDefined();
      expect(Object.keys(first), label).toHaveLength(1);
      expect(security, label).not.toEqual(SECURITY_OR_PAIR);
    }
  });

  it("gives the four storefront paths the storefront key", async () => {
    const spec = (await generateSpec()) as unknown as Spec;
    const operations = specOperations(spec);

    for (const path of STOREFRONT_PATHS) {
      const operation = operations.find((entry) => entry.path === path);
      expect(operation, path).toBeDefined();
      expect(operation?.security, path).toEqual([{ storefrontKey: [] }]);
    }
  });

  it("gives admin paths the session cookie", async () => {
    const spec = (await generateSpec()) as unknown as Spec;
    const operations = specOperations(spec);

    for (const path of [
      "/staff/me",
      "/products/list",
      "/orders/list",
      "/dashboard/summary",
    ]) {
      const operation = operations.find((entry) => entry.path === path);
      expect(operation, path).toBeDefined();
      expect(operation?.security, path).toEqual([{ sessionCookie: [] }]);
    }
  });

  it("names only error codes the API really returns", async () => {
    const spec = (await generateSpec()) as unknown as Spec;

    // A schema failure answers `BAD_REQUEST` (measured on `/api/rpc/listTodos`
    // with a wrong body). The old text advertised `VALIDATION_FAILED`, which
    // oRPC does not map to an HTTP status at all.
    expect(spec.info.description).toContain("BAD_REQUEST");
    expect(spec.info.description).not.toContain("VALIDATION_FAILED");
  });
});

describe("storefront document (/api/swagger/spec.json, TASK-17.1)", () => {
  it("lists exactly the four storefront operations", async () => {
    const spec = (await generateStorefrontSpec()) as unknown as Spec;
    const operations = specOperations(spec);

    // Exactly the public surface: no admin path, no template leftover.
    expect(Object.keys(spec.paths).sort()).toEqual(
      [...STOREFRONT_PATHS].sort(),
    );
    expect(operations).toHaveLength(STOREFRONT_PATHS.length);

    for (const { path, method, security } of operations) {
      expect(`${method.toUpperCase()} ${path}`).toMatch(/^POST \/storefront\//);
      expect(security, path).toEqual([{ storefrontKey: [] }]);
    }
  });

  it("documents only the storefront key, never the admin session", async () => {
    const spec = (await generateStorefrontSpec()) as unknown as Spec;
    const schemes = spec.components.securitySchemes;

    // The four operations reference `storefrontKey`, so that scheme must stay;
    // `sessionCookie` would be a dangling definition in a document that never
    // uses it, and it would suggest the admin session opens these paths.
    expect(Object.keys(schemes)).toEqual(["storefrontKey"]);
    expect(schemes.storefrontKey).toMatchObject({
      type: "apiKey",
      in: "header",
      name: "x-storefront-key",
    });

    const serialized = JSON.stringify(spec);
    expect(serialized).not.toContain("sessionCookie");
    expect(serialized).not.toContain("better-auth.session_token");

    // A canary per admin group: if the filter ever widens, one of these lands.
    for (const adminPath of [
      "/products/list",
      "/orders/list",
      "/staff/me",
      "/dashboard/summary",
      "/shipping/zones",
    ]) {
      expect(Object.keys(spec.paths), adminPath).not.toContain(adminPath);
    }
  });

  it("is its own document, with the storefront identity and the same servers", async () => {
    const spec = (await generateStorefrontSpec()) as unknown as Spec;

    expect(spec.openapi).toMatch(/^3\.1\./);
    expect(spec.info.title).not.toBe("Shop Admin API");
    expect(spec.info.title).toContain("Storefront");
    expect(spec.info.description).toContain("x-storefront-key");
    // "Try it out" must resolve to /api/storefront/... on both servers.
    expect(spec.servers).toEqual([
      expect.objectContaining({ url: "http://localhost:3000/api" }),
      expect.objectContaining({ url: "https://shop-admin.filixer.uk/api" }),
    ]);
    // Per-operation security only, same as the main document.
    expect(spec.security).toBeUndefined();
  });

  it("leaves the main document at 161 paths with both schemes", async () => {
    // Both documents come from one router; a second plugin must not change the
    // first one's options or its output.
    const main = (await generateSpec()) as unknown as Spec;

    expect(specOperations(main)).toHaveLength(EXPECTED_OPERATION_COUNT);
    expect(Object.keys(main.components.securitySchemes).sort()).toEqual([
      "sessionCookie",
      "storefrontKey",
    ]);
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

  it("serves the Swagger UI page and its storefront spec too (TASK-17.1)", async () => {
    // Two reference plugins on one handler: each owns its paths, so the second
    // must answer without the first (Scalar) or the RPC dispatch swallowing it.
    for (const url of [
      "http://localhost/api/swagger",
      "http://localhost/api/swagger/spec.json",
    ]) {
      const res = await handleApiRequest({ request: new Request(url) });
      expect(res.status, url).toBe(200);
    }

    // Body assertions live on the production build: the plugin answers with a
    // `File` body, which jsdom cannot consume (see the file header).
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
