import { SmartCoercionPlugin } from "@orpc/json-schema";
import type { OpenAPIGeneratorGenerateOptions } from "@orpc/openapi";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { OpenAPIReferencePlugin } from "@orpc/openapi/plugins";
import { onError } from "@orpc/server";
import { ZodToJsonSchemaConverter } from "@orpc/zod/zod4";
import { createFileRoute } from "@tanstack/react-router";

import router from "@/orpc/router";
import "@/polyfill";

import packageJson from "../../package.json";

const API_TITLE = "Shop Admin API";

/** Separate identity: this document never describes an admin operation. */
const STOREFRONT_API_TITLE = "Shop Admin — Storefront API";

const ADMIN_GROUPS = [
  "`staff`",
  "`products`",
  "`media`",
  "`collections`",
  "`inventory`",
  "`customers`",
  "`discounts`",
  "`campaigns`",
  "`orders`",
  "`shipping`",
  "`tax`",
  "`payments`",
  "`dashboard`",
  "`audit`",
] as const;

/** Both documents serve the same REST surface, so both list the same servers. */
const API_SERVERS = [
  {
    url: "http://localhost:3000/api",
    description: "Local development (`bun dev`)",
  },
  {
    url: "https://shop-admin.filixer.uk/api",
    description: "Production",
  },
] as const;

/**
 * One definition, used by both documents: the storefront document must keep the
 * scheme its operations reference (`security: [{ storefrontKey: [] }]`), and the
 * admin document must describe it the same way.
 */
const STOREFRONT_SECURITY_SCHEME = {
  type: "apiKey",
  in: "header",
  name: "x-storefront-key",
  description: [
    "Server-to-server key for the public storefront, compared against `STOREFRONT_API_KEY` in constant time.",
    "Covers the four `storefront` procedures: `storefront/catalog/list`, `storefront/catalog/bySlug`, `storefront/collections/list`, `storefront/collections/bySlug`.",
    "A session cookie is not accepted here, and this key is not accepted by admin procedures.",
  ].join(" "),
} as const;

/**
 * The OpenAPI document served at `GET /api/spec.json` and rendered by Scalar at
 * `GET /api`. Exported so `openapi.test.ts` asserts the document the route
 * actually serves, instead of a copy that can drift.
 *
 * Auth here is documentation only — the procedures keep enforcing their own
 * guards (`staffProcedure` + RBAC for admin, `storefrontMiddleware` for the
 * public API). Each operation declares the one scheme it accepts, annotated on
 * the middleware that enforces it (`oo.spec` in `src/orpc/procedure.ts`), so
 * Scalar preselects the right one per path instead of offering the OR pair.
 *
 * There is deliberately **no** top-level `security`: it would be inherited by
 * any operation that forgets to declare its own, and the generator does not
 * merge the two (measured on `@orpc/openapi` 1.15.0 — an operation's own array
 * replaces the top-level one). `openapi.test.ts` holds the invariant that all
 * operations declare exactly one scheme, so a new procedure cannot slip through
 * unauthenticated-by-accident.
 */
export const openApiSpecGenerateOptions: OpenAPIGeneratorGenerateOptions = {
  info: {
    title: API_TITLE,
    version: packageJson.version,
    description: [
      "HTTP API for the Shop Admin store: products and variants, media, collections, inventory, customers, discounts, campaigns, orders, shipping, tax, payments, dashboard analytics, audit logs, and the public storefront.",
      "",
      "Every procedure is also callable as JSON-RPC at `POST /api/rpc` with the same input/output schemas; this document describes the same router as REST paths so a non-RPC client can read it.",
      "",
      "Authentication is one scheme per path, and every operation below declares the single scheme it accepts: admin paths use the better-auth session cookie (`sessionCookie`), public storefront paths use the `x-storefront-key` header (`storefrontKey`). Errors are returned as oRPC error bodies with the mapped codes — `BAD_REQUEST` for invalid input, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, and so on.",
    ].join("\n"),
  },
  servers: [...API_SERVERS],
  components: {
    securitySchemes: {
      sessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "better-auth.session_token",
        description: [
          "Admin console session, issued by better-auth when an owner or staff member signs in at `/sign-in`; the browser sends it on every request.",
          `Covers the admin groups: ${ADMIN_GROUPS.join(", ")} (row-level permission is enforced server-side by RBAC, so a session does not imply access to every group).`,
          "Not accepted by storefront procedures.",
        ].join(" "),
      },
      storefrontKey: { ...STOREFRONT_SECURITY_SCHEME },
    },
  },
  /**
   * The template shipped a `todos` router that is still mounted on `/api/rpc`
   * and used by nothing in the app. Removing it is a router change; the docs
   * only need to stop advertising an API this product does not have.
   */
  filter: ({ path }): boolean =>
    path[0] !== "listTodos" && path[0] !== "addTodo",
};

/**
 * The storefront's own document, served at `GET /api/swagger/spec.json` and
 * rendered at `GET /api/swagger` (TASK-17.1).
 *
 * It is a filtered view of the same router, not a second API: a client that
 * only calls the public storefront should not have to read 157 admin operations
 * it cannot use. `filter` keeps the four `storefront.*` procedures and their
 * `security: [{ storefrontKey: [] }]` annotation, so the scheme below is the one
 * the document actually references — dropping `sessionCookie` is safe because no
 * operation in this document names it.
 *
 * There is no top-level `security` here either, for the same reason as the main
 * document: each operation states the single scheme it accepts.
 */
export const storefrontOpenApiSpecGenerateOptions: OpenAPIGeneratorGenerateOptions =
  {
    info: {
      title: STOREFRONT_API_TITLE,
      version: packageJson.version,
      description: [
        "Read-only API for the public storefront: catalog and collection lookups by slug.",
        "",
        "Server-to-server only. Authenticate with the `x-storefront-key` header, whose value is compared against `STOREFRONT_API_KEY` on the server in constant time; the admin console session is **not** accepted on these paths, and this key is not accepted by any admin path.",
        "",
        'A call without a valid key answers `401`: `UNAUTHORIZED` when the key is wrong, and `"Storefront API key is not configured on server"` while `STOREFRONT_API_KEY` has not been set. Invalid input answers `BAD_REQUEST`.',
      ].join("\n"),
    },
    servers: [...API_SERVERS],
    components: {
      securitySchemes: {
        storefrontKey: { ...STOREFRONT_SECURITY_SCHEME },
      },
    },
    filter: ({ path }): boolean => path[0] === "storefront",
  };

const handler = new OpenAPIHandler(router, {
  interceptors: [
    onError((error) => {
      console.error(error);
    }),
  ],
  plugins: [
    new SmartCoercionPlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
    }),
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
      docsTitle: API_TITLE,
      specGenerateOptions: openApiSpecGenerateOptions,
    }),
    /**
     * Classic Swagger UI for the storefront only (TASK-17.1). A separate plugin
     * instance, because each one owns its generator and `specGenerateOptions`:
     * this is how the page can show four paths while `/api` keeps 161. The
     * composite runs the plugins in `order`, and each only answers the
     * `docsPath`/`specPath` it owns, so `/api` stays Scalar's.
     *
     * Assets are pinned to one `swagger-ui-dist` 5.x release on unpkg (the docs
     * UI is already CDN-served and the renderer has no SRI hook, so self-hosting
     * would add a dependency for nothing). Never `latest`: a UI that changes
     * under a released document is not a docs page, it is a moving target.
     */
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
      docsProvider: "swagger",
      docsPath: "/swagger",
      specPath: "/swagger/spec.json",
      docsTitle: STOREFRONT_API_TITLE,
      docsScriptUrl:
        "https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js",
      docsCssUrl: "https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui.css",
      specGenerateOptions: storefrontOpenApiSpecGenerateOptions,
    }),
  ],
});

export const handleApiRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> => {
  const { response } = await handler.handle(request, {
    prefix: "/api",
    context: {
      headers: request.headers,
    },
  });

  return response ?? new Response("Not Found", { status: 404 });
};

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: {
      HEAD: handleApiRequest,
      GET: handleApiRequest,
      POST: handleApiRequest,
      PUT: handleApiRequest,
      PATCH: handleApiRequest,
      DELETE: handleApiRequest,
    },
  },
});
