import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Env } from "../config/env.js";
import { HttpError } from "../http/errors.js";

const API = "https://api.razorpay.com/v1";

export type RazorpayOrder = { id: string; amountPaise: number; currency: "INR" };
export type RazorpayRefund = { id: string; amountPaise: number; status: string };
export type RazorpayPayment = {
  id: string;
  orderId: string;
  amountPaise: number;
  status: string;
  createdAt: Date;
};

export interface RazorpayGateway {
  createOrder(input: {
    amountPaise: number;
    receipt: string;
    notes: Record<string, string>;
  }): Promise<RazorpayOrder>;
  refund(input: {
    paymentId: string;
    amountPaise: number;
    receipt: string;
    idempotencyKey: string;
  }): Promise<RazorpayRefund>;
  listPayments(from: Date, to: Date): Promise<RazorpayPayment[]>;
  listRefunds(from: Date, to: Date): Promise<RazorpayRefund[]>;
}

export function paymentSignature(
  orderId: string,
  paymentId: string,
  secret: string,
): string {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

export function paymentSignatureMatches(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): boolean {
  return safeEqual(paymentSignature(orderId, paymentId, secret), signature);
}

export function webhookSignature(rawBody: Buffer, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function webhookSignatureMatches(
  rawBody: Buffer,
  signature: string,
  secret: string,
): boolean {
  return safeEqual(webhookSignature(rawBody, secret), signature);
}

export type RazorpayConfig = {
  gateway: RazorpayGateway;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
};

// With no Razorpay keys (allowed outside production), every gateway call fails
// with 503. The signature secrets are random per process, so no checkout
// signature or webhook can be forged against an empty key.
export function razorpayFromEnv(
  env: Env,
  fetchImpl: typeof fetch = fetch,
): RazorpayConfig {
  if (env.paymentsEnabled) {
    return {
      gateway: createRazorpayGateway(
        env.RAZORPAY_KEY_ID,
        env.RAZORPAY_KEY_SECRET,
        fetchImpl,
      ),
      keyId: env.RAZORPAY_KEY_ID,
      keySecret: env.RAZORPAY_KEY_SECRET,
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
    };
  }
  return {
    gateway: disabledRazorpayGateway(),
    keyId: "",
    keySecret: randomBytes(32).toString("hex"),
    webhookSecret: randomBytes(32).toString("hex"),
  };
}

export function disabledRazorpayGateway(): RazorpayGateway {
  const off = async (): Promise<never> => {
    throw new HttpError(503, "Payments are not set up");
  };
  return { createOrder: off, refund: off, listPayments: off, listRefunds: off };
}

export function createRazorpayGateway(
  keyId: string,
  keySecret: string,
  fetchImpl: typeof fetch = fetch,
): RazorpayGateway {
  const auth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;

  async function call(path: string, init: RequestInit = {}): Promise<unknown> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", auth);
    if (init.body) headers.set("Content-Type", "application/json");
    const response = await fetchImpl(`${API}${path}`, { ...init, headers });
    const text = await response.text();
    if (!response.ok) throw new HttpError(502, "Razorpay request failed");
    return text === "" ? {} : JSON.parse(text);
  }

  return {
    async createOrder(input) {
      const body = (await call("/orders", {
        method: "POST",
        body: JSON.stringify({
          amount: input.amountPaise,
          currency: "INR",
          receipt: input.receipt.slice(0, 40),
          notes: input.notes,
        }),
      })) as { id?: unknown; amount?: unknown; currency?: unknown };
      if (
        typeof body.id !== "string" ||
        body.currency !== "INR" ||
        body.amount !== input.amountPaise
      ) {
        throw new HttpError(502, "Razorpay request failed");
      }
      return { id: body.id, amountPaise: input.amountPaise, currency: "INR" };
    },

    async refund(input) {
      const body = (await call(
        `/payments/${encodeURIComponent(input.paymentId)}/refund`,
        {
          method: "POST",
          headers: { "X-Refund-Idempotency": input.idempotencyKey },
          body: JSON.stringify({
            amount: input.amountPaise,
            speed: "normal",
            receipt: input.receipt.slice(0, 40),
          }),
        },
      )) as { id?: unknown; amount?: unknown; status?: unknown };
      if (typeof body.id !== "string" || body.amount !== input.amountPaise) {
        throw new HttpError(502, "Razorpay request failed");
      }
      return {
        id: body.id,
        amountPaise: input.amountPaise,
        status: typeof body.status === "string" ? body.status : "pending",
      };
    },

    async listPayments(from, to) {
      return listCollection("/payments", from, to, call, (item) => {
        if (typeof item.id !== "string" || typeof item.amount !== "number") return null;
        return {
          id: item.id,
          orderId: typeof item.order_id === "string" ? item.order_id : "",
          amountPaise: item.amount,
          status: typeof item.status === "string" ? item.status : "",
          createdAt: new Date(
            (typeof item.created_at === "number" ? item.created_at : 0) * 1000,
          ),
        };
      });
    },

    async listRefunds(from, to) {
      return listCollection("/refunds", from, to, call, (item) => {
        if (typeof item.id !== "string" || typeof item.amount !== "number") return null;
        return {
          id: item.id,
          amountPaise: item.amount,
          status: typeof item.status === "string" ? item.status : "",
        };
      });
    },
  };
}

async function listCollection<T>(
  path: string,
  from: Date,
  to: Date,
  call: (path: string) => Promise<unknown>,
  map: (item: Record<string, unknown>) => T | null,
): Promise<T[]> {
  const rows: T[] = [];
  const count = 100;
  for (let skip = 0; skip < 2_000; skip += count) {
    const query = new URLSearchParams({
      from: String(Math.floor(from.getTime() / 1000)),
      to: String(Math.floor(to.getTime() / 1000)),
      count: String(count),
      skip: String(skip),
    });
    const body = (await call(`${path}?${query}`)) as { items?: unknown };
    const items = Array.isArray(body.items) ? body.items : [];
    for (const item of items) {
      if (typeof item !== "object" || item === null) continue;
      const mapped = map(item as Record<string, unknown>);
      if (mapped) rows.push(mapped);
    }
    if (items.length < count) break;
  }
  return rows;
}

function safeEqual(expected: string, received: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
