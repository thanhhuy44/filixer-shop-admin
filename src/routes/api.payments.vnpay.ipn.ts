import { createFileRoute } from "@tanstack/react-router";

import { handleVnpayIpn } from "@/lib/vnpay-ipn.ts";

export const Route = createFileRoute("/api/payments/vnpay/ipn")({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }): Promise<Response> => {
        return handleVnpayIpn(request);
      },
    },
  },
});
