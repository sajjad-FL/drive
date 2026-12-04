"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { startBooking } from "../app/account/actions";

export function BookButton({
  vehicleId,
  pickupAt,
  returnAt,
  free = false,
}: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
  /** No booking fee: the booking goes straight to the shop as a request. */
  free?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60"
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
            ? "Sending your request…"
            : "Starting the booking…"
          : free
            ? "Send booking request"
            : "Book and pay the fee"}
      </button>
      {error ? <p className="text-[0.9375rem] text-navy">{error}</p> : null}
    </div>
  );
}
