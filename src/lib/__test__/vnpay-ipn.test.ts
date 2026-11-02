import { describe, expect, it, vi } from "vitest";

import type { db } from "@/db/index.ts";
import {
  buildVnpaySignature,
  handleVnpayIpn,
  processVnpayIpn,
  verifyVnpayIpnChecksum,
} from "@/lib/vnpay-ipn.ts";

describe("VNPay IPN Verification & Settlement (TASK-8.2)", () => {
  const secretKey = "vnpay-secret-for-unit-testing";
  const tmnCode = "TESTTMN01";
  const testOrderId = "d0000000-0000-4000-a000-000000000001";
  const testOrderNumber = "#1001";

  const createSampleParams = (overrides?: Record<string, string>) => {
    const base: Record<string, string> = {
      vnp_Amount: "84500000", // 845,000 VND * 100
      vnp_BankCode: "NCB",
      vnp_BankTranNo: "VNP14555555",
      vnp_CardType: "ATM",
      vnp_Command: "pay",
      vnp_CreateDate: "20261102210000",
      vnp_CurrCode: "VND",
      vnp_IpAddr: "127.0.0.1",
      vnp_Locale: "vn",
      vnp_OrderInfo: "Thanh+toan+don+hang+1001",
      vnp_PayDate: "20261102210500",
      vnp_ResponseCode: "00",
      vnp_TmnCode: tmnCode,
      vnp_TransactionNo: "14555555",
      vnp_TransactionStatus: "00",
      vnp_TxnRef: "1001",
      vnp_Version: "2.1.0",
    };

    const merged = { ...base, ...overrides };
    if (!overrides?.vnp_SecureHash) {
      merged.vnp_SecureHash = buildVnpaySignature(merged, secretKey);
    }
    return merged;
  };

  const setupMockTx = (orderRecord: any) => {
    let currentOrder = orderRecord ? { ...orderRecord } : null;
    let updateCalledWith: any = null;

    const mockTx = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            for: vi.fn().mockImplementation(() => {
              if (!currentOrder) return Promise.resolve([]);
              return Promise.resolve([currentOrder]);
            }),
          }),
        }),
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockImplementation((val: any) => {
          updateCalledWith = val;
          currentOrder = { ...currentOrder, ...val };
          return {
            where: vi.fn().mockResolvedValue([currentOrder]),
          };
        }),
      }),
    };

    const mockDb = {
      transaction: vi.fn().mockImplementation(async (cb: any) => {
        return await cb(mockTx);
      }),
    } as unknown as typeof db;

    return {
      mockDb,
      getCurrentOrder: () => currentOrder,
      getUpdatePayload: () => updateCalledWith,
    };
  };

  describe("HMAC-SHA512 Checksum Calculation & Timing-Safe Verification", () => {
    it("sorts keys alphabetically and builds valid signature", () => {
      const params = createSampleParams();
      expect(params.vnp_SecureHash).toBeDefined();
      expect(params.vnp_SecureHash.length).toBe(128); // SHA-512 hex length

      const isValid = verifyVnpayIpnChecksum(params, secretKey);
      expect(isValid).toBe(true);
    });

    it("rejects tampered amount or parameters with timingSafeEqual", () => {
      const params = createSampleParams();
      const tampered = { ...params, vnp_Amount: "99999900" }; // Tampered amount
      expect(verifyVnpayIpnChecksum(tampered, secretKey)).toBe(false);
    });

    it("rejects empty, missing, or malformed secureHash", () => {
      const params = createSampleParams();
      delete (params as any).vnp_SecureHash;
      expect(verifyVnpayIpnChecksum(params, secretKey)).toBe(false);

      expect(
        verifyVnpayIpnChecksum(
          { ...params, vnp_SecureHash: "short" },
          secretKey,
        ),
      ).toBe(false);
    });
  });

  describe("VNPay IPN State Machine & Idempotency Criteria (QC 11 Cases)", () => {
    it("1. Checksum mismatch -> returns { RspCode: '97', Message: 'Invalid Checksum' } and leaves order unchanged", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams({ vnp_SecureHash: "bad-hash" });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("97");
      expect(res.Message).toBe("Invalid Checksum");
      expect(getCurrentOrder().financialStatus).toBe("pending");
    });

    it("2. Order not found -> returns { RspCode: '01', Message: 'Order not found' }", async () => {
      const { mockDb } = setupMockTx(null); // No order found

      const params = createSampleParams({ vnp_TxnRef: "UNKNOWN_999" });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("01");
      expect(res.Message).toBe("Order not found");
    });

    it("3. Order already confirmed (financialStatus === 'paid') -> returns { RspCode: '02', Message: 'Order already confirmed' } (Idempotent)", async () => {
      const { mockDb, getUpdatePayload } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "paid", // Already paid
        totalPrice: "845000.00",
      });

      const params = createSampleParams();
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("02");
      expect(res.Message).toBe("Order already confirmed");
      expect(getUpdatePayload()).toBeNull(); // No re-update
    });

    it("4. Amount mismatch -> returns { RspCode: '04', Message: 'Invalid amount' } and does not mark paid", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "500000.00", // Order expects 50,000,000 in vnp_Amount
      });

      const params = createSampleParams({ vnp_Amount: "10000000" }); // 100,000 VND (underpayment)
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("04");
      expect(res.Message).toBe("Invalid amount");
      expect(getCurrentOrder().financialStatus).toBe("pending");
    });

    it("5. TMN code mismatch -> returns { RspCode: '04', Message: 'Invalid amount' }", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams({ vnp_TmnCode: "WRONG_TMN" });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("04");
      expect(getCurrentOrder().financialStatus).toBe("pending");
    });

    it("6. Customer cancelled at gateway (vnp_ResponseCode: '24') -> order remains pending, returns { RspCode: '00', Message: 'Confirm Success' }", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams({
        vnp_ResponseCode: "24", // Customer cancelled
        vnp_TransactionStatus: "02",
      });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("00");
      expect(res.Message).toBe("Confirm Success");
      expect(getCurrentOrder().financialStatus).toBe("pending"); // NOT transitioned to paid
    });

    it("7. Gateway generic failure (vnp_ResponseCode: '99') -> order remains pending, returns { RspCode: '00', Message: 'Confirm Success' }", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams({
        vnp_ResponseCode: "99",
        vnp_TransactionStatus: "02",
      });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("00");
      expect(getCurrentOrder().financialStatus).toBe("pending");
    });

    it("8. Valid signature & success (vnp_ResponseCode: '00') -> transitions order to paid and returns RspCode: '00'", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams({
        vnp_ResponseCode: "00",
        vnp_TransactionStatus: "00",
      });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("00");
      expect(res.Message).toBe("Confirm Success");
      expect(getCurrentOrder().financialStatus).toBe("paid");
    });

    it("9. Matches order by orderNumber with '#', without '#', or by UUID id", async () => {
      // 9a. With '#'
      const { mockDb: db1, getCurrentOrder: getOrder1 } = setupMockTx({
        id: testOrderId,
        orderNumber: "#1001",
        financialStatus: "pending",
        totalPrice: "845000.00",
      });
      const params1 = createSampleParams({ vnp_TxnRef: "#1001" });
      const res1 = await processVnpayIpn(params1, {
        dbClient: db1,
        secret: secretKey,
        tmnCode,
      });
      expect(res1.RspCode).toBe("00");
      expect(getOrder1().financialStatus).toBe("paid");

      // 9b. By UUID id
      const { mockDb: db2, getCurrentOrder: getOrder2 } = setupMockTx({
        id: testOrderId,
        orderNumber: "#1001",
        financialStatus: "pending",
        totalPrice: "845000.00",
      });
      const params2 = createSampleParams({ vnp_TxnRef: testOrderId });
      const res2 = await processVnpayIpn(params2, {
        dbClient: db2,
        secret: secretKey,
        tmnCode,
      });
      expect(res2.RspCode).toBe("00");
      expect(getOrder2().financialStatus).toBe("paid");
    });

    it("10. Concurrency race prevention: first call marks paid, second parallel call receives '02' idempotent confirmation", async () => {
      let orderState = {
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      };

      let locked = false;
      const wait = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));

      const concurrentDb = {
        transaction: vi.fn().mockImplementation(async (cb: any) => {
          // Simulate serialization of FOR UPDATE lock
          while (locked) {
            await wait(5);
          }
          locked = true;
          try {
            const tx = {
              select: vi.fn().mockReturnValue({
                from: vi.fn().mockReturnValue({
                  where: vi.fn().mockReturnValue({
                    for: vi.fn().mockImplementation(async () => {
                      return [{ ...orderState }];
                    }),
                  }),
                }),
              }),
              update: vi.fn().mockReturnValue({
                set: vi.fn().mockImplementation((val: any) => {
                  orderState = { ...orderState, ...val };
                  return {
                    where: vi.fn().mockResolvedValue([orderState]),
                  };
                }),
              }),
            };
            return await cb(tx);
          } finally {
            locked = false;
          }
        }),
      } as unknown as typeof db;

      const params = createSampleParams();

      // Fire 2 parallel requests
      const [first, second] = await Promise.all([
        processVnpayIpn(params, {
          dbClient: concurrentDb,
          secret: secretKey,
          tmnCode,
        }),
        processVnpayIpn(params, {
          dbClient: concurrentDb,
          secret: secretKey,
          tmnCode,
        }),
      ]);

      const rspCodes = [first.RspCode, second.RspCode];
      expect(rspCodes).toContain("00");
      expect(rspCodes).toContain("02");
      expect(orderState.financialStatus).toBe("paid");
    });

    it("11. handleVnpayIpn HTTP route handler always returns status 200 with application/json", async () => {
      const { mockDb } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const params = createSampleParams();
      const queryString = Object.entries(params)
        .map(([k, v]) => `${k}=${v}`)
        .join("&");

      const req = new Request(
        `http://localhost:4333/api/payments/vnpay/ipn?${queryString}`,
        { method: "GET" },
      );

      const response = await handleVnpayIpn(req, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "application/json",
      );

      const body = await response.json();
      expect(body).toEqual({ RspCode: "00", Message: "Confirm Success" });
    });

    it("12. C12: vnp_TxnRef encoded as '%23QC118-C12' resolves order with '#QC118-C12' and transitions to paid", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: "#QC118-C12",
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      // Raw param contains %23QC118-C12, signature is computed on the raw parameter
      const params = createSampleParams({ vnp_TxnRef: "%23QC118-C12" });
      const res = await processVnpayIpn(params, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("00");
      expect(res.Message).toBe("Confirm Success");
      expect(getCurrentOrder().financialStatus).toBe("paid");
    });

    it("13. C11: Fallback removed: signature calculated on decoded params when raw query was sent must return RspCode: '97'", async () => {
      const { mockDb, getCurrentOrder } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      // Raw params has %23QC118-C12
      const rawParams: Record<string, string> = {
        vnp_Amount: "84500000",
        vnp_ResponseCode: "00",
        vnp_TmnCode: tmnCode,
        vnp_TxnRef: "%23QC118-C12",
      };

      // Attacker or decoded client computes hash on decoded "#QC118-C12" instead of raw "%23QC118-C12"
      const decodedParams = { ...rawParams, vnp_TxnRef: "#QC118-C12" };
      rawParams.vnp_SecureHash = buildVnpaySignature(decodedParams, secretKey);

      const res = await processVnpayIpn(rawParams, {
        dbClient: mockDb,
        secret: secretKey,
        tmnCode,
      });

      expect(res.RspCode).toBe("97");
      expect(res.Message).toBe("Invalid Checksum");
      expect(getCurrentOrder().financialStatus).toBe("pending");
    });

    it("14. X1: Missing vnp_TmnCode when configured returns RspCode: '04'; unconfigured VNPAY_TMN_CODE returns RspCode: '99'", async () => {
      const { mockDb: db1 } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      // 14a. Request completely lacks vnp_TmnCode when server has configured tmnCode -> returns 04
      const paramsWithoutTmn = createSampleParams();
      delete (paramsWithoutTmn as any).vnp_TmnCode;
      paramsWithoutTmn.vnp_SecureHash = buildVnpaySignature(
        paramsWithoutTmn,
        secretKey,
      );

      const res1 = await processVnpayIpn(paramsWithoutTmn, {
        dbClient: db1,
        secret: secretKey,
        tmnCode,
      });
      expect(res1.RspCode).toBe("04");
      expect(res1.Message).toBe("Invalid amount");

      // 14b. Server has no VNPAY_TMN_CODE configured -> returns 99 without mutating order
      const { mockDb: db2, getCurrentOrder: getOrder2 } = setupMockTx({
        id: testOrderId,
        orderNumber: testOrderNumber,
        financialStatus: "pending",
        totalPrice: "845000.00",
      });

      const validParams = createSampleParams();
      const res2 = await processVnpayIpn(validParams, {
        dbClient: db2,
        secret: secretKey,
        tmnCode: "", // Server unconfigured
      });
      expect(res2.RspCode).toBe("99");
      expect(res2.Message).toBe("Merchant configuration error");
      expect(getOrder2().financialStatus).toBe("pending");
    });
  });
});
