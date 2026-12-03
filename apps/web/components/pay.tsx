"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmPayment, payBooking } from "../app/account/actions";
import type { CheckoutOrder } from "../lib/trip-view";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";

export function PayButton({ bookingId, label }: { bookingId: string; label: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className={buttonClass}
        disabled={pending} aria-busy={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void payBooking(bookingId).then(async (order) => {
            if (!order.ok || !order.data) {
              setError(order.ok ? "Unexpected payment response" : order.error);
              setPending(false);
              return;
            }
            const paid = await openCheckout(order.data, bookingId);
            setPending(false);
            if (!paid.ok) setError(paid.error);
            else router.refresh();
          });
        }}
      >
        {pending ? "Opening payment…" : label}
      </button>
      {error ? <p className="text-[0.9375rem] text-navy">{error}</p> : null}
    </div>
  );
}

export async function openCheckout(
  order: CheckoutOrder,
  bookingId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await loadCheckout();
  } catch {
    return { ok: false, error: "The payment window did not load" };
  }
  const Razorpay = window.Razorpay;
  if (!Razorpay) return { ok: false, error: "The payment window did not load" };
  return new Promise((resolve) => {
    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      order_id: order.orderId,
      name: "Dwijo",
      description: "Booking fee",
      handler(response) {
        void confirmPayment({
          bookingId,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        }).then((result) => resolve(result.ok ? { ok: true } : result));
      },
      modal: {
        ondismiss() {
          resolve({ ok: false, error: "Payment was not finished" });
        },
      },
    });
    checkout.open();
  });
}

function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("checkout"));
    document.body.appendChild(script);
  });
}

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      order_id: string;
      name: string;
      description: string;
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void;
      modal: { ondismiss: () => void };
    }) => { open: () => void };
  }
}
