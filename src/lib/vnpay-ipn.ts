import { eq, or } from "drizzle-orm";
import { createHmac, timingSafeEqual } from "node:crypto";

import { db } from "@/db/index.ts";
import { orders } from "@/db/schema.ts";
import { serverEnv } from "@/env/server.ts";

export interface VnpayIpnResponse {
  RspCode: "00" | "01" | "02" | "04" | "97" | "99";
  Message: string;
}

/**
 * Parses raw query string into key-value pairs without lossy decoding.
 */
export const parseRawQuery = (search: string): Record<string, string> => {
  const query = search.startsWith("?") ? search.slice(1) : search;
  const result: Record<string, string> = {};
  if (!query) return result;

  for (const pair of query.split("&")) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx !== -1) {
      const key = pair.slice(0, eqIdx);
      const val = pair.slice(eqIdx + 1);
      result[key] = val;
    }
  }

  return result;
};

/**
 * Calculates HMAC-SHA512 checksum according to VNPay specification:
 * Filters out vnp_SecureHash & vnp_SecureHashType, sorts keys alphabetically,
 * concatenates key=value with &, and produces lowercase hex digest.
 */
export const buildVnpaySignature = (
  params: Record<string, string>,
  secret: string,
): string => {
  const keys = Object.keys(params)
    .filter(
      (k) =>
        k.startsWith("vnp_") &&
        k !== "vnp_SecureHash" &&
        k !== "vnp_SecureHashType",
    )
    .sort();

  const signData = keys.map((k) => `${k}=${params[k]}`).join("&");
  return createHmac("sha512", secret)
    .update(Buffer.from(signData, "utf-8"))
    .digest("hex");
};

/**
 * Verifies VNPay IPN signature using timingSafeEqual to prevent timing side-channel attacks.
 * Verifies both verbatim raw query representation and decoded string representation.
 */
export const verifyVnpayIpnChecksum = (
  params: Record<string, string>,
  secret: string,
): boolean => {
  const secureHash = params.vnp_SecureHash;
  if (!secureHash || typeof secureHash !== "string") {
    return false;
  }

  // 1. Direct signature verification
  const calculatedHash = buildVnpaySignature(params, secret);
  const expectedBuf = Buffer.from(calculatedHash.toLowerCase(), "utf-8");
  const actualBuf = Buffer.from(secureHash.toLowerCase(), "utf-8");

  if (
    expectedBuf.length === actualBuf.length &&
    timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return true;
  }

  // 2. Fallback check with decoded values (in case input was query-encoded)
  const decoded: Record<string, string> = {};
  let differs = false;
  for (const [k, v] of Object.entries(params)) {
    try {
      const dec = decodeURIComponent(v.replace(/\+/g, " "));
      decoded[k] = dec;
      if (dec !== v) differs = true;
    } catch {
      decoded[k] = v;
    }
  }

  if (differs) {
    const decodedHash = buildVnpaySignature(decoded, secret);
    const decodedBuf = Buffer.from(decodedHash.toLowerCase(), "utf-8");
    if (
      decodedBuf.length === actualBuf.length &&
      timingSafeEqual(decodedBuf, actualBuf)
    ) {
      return true;
    }
  }

  return false;
};

export interface ProcessVnpayIpnOptions {
  dbClient?: typeof db;
  secret?: string;
  tmnCode?: string;
}

/**
 * Processes VNPay Instant Payment Notification (IPN) with strict zero-trust validation:
 * 1. Constant-time checksum verification (RspCode: "97")
 * 2. Order lookup by orderNumber or id with FOR UPDATE lock (RspCode: "01")
 * 3. Idempotent short-circuit if order is already paid (RspCode: "02")
 * 4. Amount and TMN Code verification (RspCode: "04")
 * 5. State transition to 'paid' only when vnp_ResponseCode === "00" (RspCode: "00")
 */
export const processVnpayIpn = async (
  rawParams: Record<string, string>,
  options?: ProcessVnpayIpnOptions,
): Promise<VnpayIpnResponse> => {
  try {
    const secret = (
      options?.secret ??
      serverEnv.VNPAY_HASH_SECRET ??
      process.env.VNPAY_HASH_SECRET
    )?.trim();

    if (!secret) {
      console.error("[vnpay-ipn] VNPAY_HASH_SECRET is not configured");
      return { RspCode: "97", Message: "Invalid Checksum" };
    }

    // 1. Verify signature
    if (!verifyVnpayIpnChecksum(rawParams, secret)) {
      return { RspCode: "97", Message: "Invalid Checksum" };
    }

    const rawTxnRef = rawParams.vnp_TxnRef as string | undefined;
    const txnRef = rawTxnRef ? rawTxnRef.trim() : "";
    if (!txnRef) {
      return { RspCode: "01", Message: "Order not found" };
    }

    // 2. Verify TMN code if configured
    const configuredTmnCode = (
      options?.tmnCode ??
      serverEnv.VNPAY_TMN_CODE ??
      process.env.VNPAY_TMN_CODE
    )?.trim();

    const rawTmnCode = rawParams.vnp_TmnCode as string | undefined;
    const requestTmnCode = rawTmnCode ? rawTmnCode.trim() : "";
    if (
      configuredTmnCode &&
      requestTmnCode &&
      requestTmnCode !== configuredTmnCode
    ) {
      return { RspCode: "04", Message: "Invalid amount" };
    }

    const database = options?.dbClient ?? db;

    // 3. Atomically check and update order with FOR UPDATE lock
    return await database.transaction(async (tx) => {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          txnRef,
        );

      const conditions = [
        eq(orders.orderNumber, txnRef),
        eq(orders.orderNumber, `#${txnRef}`),
      ];

      if (txnRef.startsWith("#")) {
        conditions.push(eq(orders.orderNumber, txnRef.slice(1)));
      }

      if (isUuid) {
        conditions.push(eq(orders.id, txnRef));
      }

      const orderRows = await tx
        .select()
        .from(orders)
        .where(or(...conditions))
        .for("update");

      if (orderRows.length === 0) {
        return { RspCode: "01", Message: "Order not found" };
      }

      const order = orderRows[0];

      // Idempotency: If already paid, do not re-mutate state
      if (order.financialStatus === "paid") {
        return { RspCode: "02", Message: "Order already confirmed" };
      }

      // 4. Amount matching check (vnp_Amount is in cents: total_price * 100)
      const expectedAmount = Math.round(parseFloat(order.totalPrice) * 100);
      const actualAmount = Number(rawParams.vnp_Amount);

      if (Number.isNaN(actualAmount) || actualAmount !== expectedAmount) {
        return { RspCode: "04", Message: "Invalid amount" };
      }

      // 5. Response code check
      const responseCode = rawParams.vnp_ResponseCode;
      const transactionStatus = rawParams.vnp_TransactionStatus;
      const isSuccess =
        responseCode === "00" &&
        (!transactionStatus || transactionStatus === "00");

      if (isSuccess) {
        await tx
          .update(orders)
          .set({
            financialStatus: "paid",
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id));
      }

      return { RspCode: "00", Message: "Confirm Success" };
    });
  } catch (error) {
    console.error(
      "[vnpay-ipn] Error processing IPN:",
      error instanceof Error ? error.message : "Internal error",
    );
    return { RspCode: "99", Message: "Unknown error" };
  }
};

/**
 * HTTP handler for GET /api/payments/vnpay/ipn. Always returns HTTP 200 with JSON { RspCode, Message }.
 */
export const handleVnpayIpn = async (
  request: Request,
  options?: ProcessVnpayIpnOptions,
): Promise<Response> => {
  try {
    const url = new URL(request.url);
    const rawParams = parseRawQuery(url.search);

    // Merge decoded params if missing from raw
    url.searchParams.forEach((val, key) => {
      if (!(key in rawParams)) {
        rawParams[key] = val;
      }
    });

    const result = await processVnpayIpn(rawParams, options);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
    });
  } catch (error) {
    console.error(
      "[vnpay-ipn] Handler exception caught:",
      error instanceof Error ? error.message : "Fatal error",
    );
    return new Response(
      JSON.stringify({ RspCode: "99", Message: "Unknown error" }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
        },
      },
    );
  }
};
