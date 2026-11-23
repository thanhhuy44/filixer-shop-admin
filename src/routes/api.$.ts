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
  servers: [
    {
      url: "http://localhost:3000/api",
      description: "Local development (`bun dev`)",
    },
    {
      url: "https://shop-admin.filixer.uk/api",
      description: "Production",
    },
  ],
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
      storefrontKey: {
        type: "apiKey",
        in: "header",
        name: "x-storefront-key",
        description: [
          "Server-to-server key for the public storefront, compared against `STOREFRONT_API_KEY` in constant time.",
          "Covers the four `storefront` procedures: `storefront/catalog/list`, `storefront/catalog/bySlug`, `storefront/collections/list`, `storefront/collections/bySlug`.",
          "A session cookie is not accepted here, and this key is not accepted by admin procedures.",
        ].join(" "),
      },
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
