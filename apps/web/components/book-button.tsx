"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { startBooking } from "../app/account/actions";

export function BookButton({
  vehicleId,
  pickupAt,
  returnAt,
}: {
  vehicleId: string;
  pickupAt: string;
  returnAt: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="inline-flex min-h-14 w-full items-center justify-center rounded-[10px] bg-blue px-5 text-lg font-semibold text-white disabled:opacity-60"
        disabled={pending}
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
        {pending ? "Starting the booking…" : "Book and pay the fee"}
      </button>
      {error ? <p className="text-lg text-navy">{error}</p> : null}
    </div>
  );
}
