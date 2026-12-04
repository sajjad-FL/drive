"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { startBooking } from "../app/account/actions";

export function BookButton({
  vehicleId,
  pickupAt,
  returnAt,
  free = false,
  bar = false,
}: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  /** No booking fee: the booking goes straight to the shop as a request. */
  free?: boolean;
  /** The phone's bottom bar: a taller button, the error floats above it. */
  bar?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className={bar ? "relative flex-1" : "flex flex-col gap-2"}>
      <button
        type="button"
        className={
          bar
            ? "inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-blue px-4 text-base font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:bg-ink disabled:opacity-60"
            : "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60"
        }
        disabled={pending} aria-busy={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void startBooking({ vehicleId, pickupAt, returnAt }).then((result) => {
            if (!result.ok) {
              setError(result.error);
              setPending(false);
              return;
            }
            router.push(`/account/bookings/${result.data.id}`);
          });
        }}
      >
        {pending
          ? free
            ? "Sending…"
            : "Starting…"
          : free
            ? "Request booking"
            : "Book and pay the fee"}
      </button>
      {error ? (
        <p
          role="alert"
          className={
            bar
              ? "absolute right-0 bottom-full left-0 mb-2 rounded-xl bg-navy px-3 py-2 text-sm text-white shadow-lg"
              : "text-[0.9375rem] text-navy"
          }
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
