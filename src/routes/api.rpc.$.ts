import { RPCHandler } from "@orpc/server/fetch";
import { createFileRoute } from "@tanstack/react-router";

import router from "@/orpc/router";
import "@/polyfill";

const handler = new RPCHandler(router);

export const handleRpcRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> => {
  const { response } = await handler.handle(request, {
    prefix: "/api/rpc",
    context: {
      headers: request.headers,
    },
  });

  return response ?? new Response("Not Found", { status: 404 });
};

export const Route = createFileRoute("/api/rpc/$")({
  server: {
    handlers: {
      HEAD: handleRpcRequest,
      GET: handleRpcRequest,
      POST: handleRpcRequest,
      PUT: handleRpcRequest,
      PATCH: handleRpcRequest,
      DELETE: handleRpcRequest,
    },
  },
});
