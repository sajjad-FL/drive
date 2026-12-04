"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  cancelBooking,
  changeDates,
  decideBill,
  extendTrip,
  handoverCode,
  presignUpload,
  raiseDispute,
  reportBreakdown,
  reviewTrip,
  sendSos,
} from "../app/account/actions";
import { kolkataIso } from "../lib/when";
import { openCheckout } from "./pay";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const inputClass = "w-full";

export function TripPanel({
  bookingId,
  status,
  pendingFeePaise,
}: {
  bookingId: string;
  status: string;
  pendingFeePaise?: number;
}) {
  return (
    <div className="flex flex-col gap-8">
      {/* The step the trip is waiting on comes first: the bill after a return, the
          review once complete. The handover code sits at the top of the booking page. */}
      {status === "RETURNED" ? <Bill bookingId={bookingId} /> : null}
      {status === "COMPLETED" ? <ReviewForm bookingId={bookingId} /> : null}
      {status === "CONFIRMED" || status === "ON_TRIP" ? (
        <ExtendForm bookingId={bookingId} pendingFeePaise={pendingFeePaise} />
      ) : null}
      <Help
        bookingId={bookingId}
        canReport={status === "ON_TRIP" || status === "INCIDENT"}
      />
      {/* A free date change is offered before cancelling. */}
      {status === "REQUESTED" || status === "CONFIRMED" ? (
        <>
          <DateForm bookingId={bookingId} />
          <CancelForm bookingId={bookingId} />
        </>
      ) : null}
    </div>
  );
}

function CancelForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Cancel</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        Cancel if your plans change, so the shop can free the vehicle. If you paid the shop
        an advance, settle it with the shop.
      </p>
      <button
        type="button"
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[0.9375rem] font-semibold text-navy hover:border-sky-line disabled:opacity-60"
        disabled={pending} aria-busy={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void cancelBooking(bookingId).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setNote(result.data.note);
            router.refresh();
          });
        }}
      >
        Cancel this booking
      </button>
      {note ? <p className="text-[0.9375rem] leading-7 text-navy">{note}</p> : null}
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </section>
  );
}

function DateForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const pickupAt = kolkataIso(String(data.get("pickup") ?? ""));
        const returnAt = kolkataIso(String(data.get("return") ?? ""));
        if (!pickupAt || !returnAt) {
          setError("Choose a pickup and a return");
          return;
        }
        setPending(true);
        setError("");
        void changeDates({ bookingId, pickupAt, returnAt }).then((result) => {
          setPending(false);
          if (!result.ok) setError(result.error);
          else router.refresh();
        });
      }}
    >
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Change the date</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        A free date change is included when you ask early enough and the vehicle is free.
        The booked price stays the same. Times are India time.
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Pickup
        <input className={inputClass} type="datetime-local" name="pickup" required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Return
        <input className={inputClass} type="datetime-local" name="return" required />
      </label>
      <button className={buttonClass} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Checking the vehicle…" : "Change the date"}
      </button>
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </form>
  );
}

function ExtendForm({
  bookingId,
  pendingFeePaise,
}: {
  bookingId: string;
  pendingFeePaise?: number;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const returnAt = kolkataIso(String(data.get("return") ?? ""));
        if (!returnAt) {
          setError("Choose the new return");
          return;
        }
        setPending(true);
        setError("");
        setNote("");
        const extended = () => {
          form.reset();
          setNote("Your return is updated.");
          router.refresh();
        };
        void extendTrip({ bookingId, returnAt }).then(async (result) => {
          if (!result.ok) {
            setPending(false);
            setError(result.error);
            return;
          }
          if (!result.data.order) {
            setPending(false);
            extended();
            return;
          }
          const paid = await openCheckout(result.data.order, bookingId);
          setPending(false);
          if (!paid.ok) setError(paid.error);
          else extended();
        });
      }}
    >
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Extend</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        The extra booking fee is paid before the return moves. Times are India time.
        {pendingFeePaise
          ? " A payment is still open. Submit the new return to pay it."
          : ""}
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        New return
        <input className={inputClass} type="datetime-local" name="return" required />
      </label>
      <button className={buttonClass} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Checking the fee…" : "Extend the trip"}
      </button>
      {note ? (
        <p role="status" className="text-[0.9375rem] leading-7 text-ok">
          {note}
        </p>
      ) : null}
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </form>
  );
}

function Help({ bookingId, canReport }: { bookingId: string; canReport: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Help</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        For an emergency, call the national numbers. A breakdown during the trip can be
        sent to the shop with your location and one photo.
      </p>
      <a className={buttonClass} href="tel:112">
        Call 112
      </a>
      {canReport ? <SosButton bookingId={bookingId} /> : null}
      <a
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[0.9375rem] font-semibold text-navy hover:border-sky-line disabled:opacity-60"
        href="tel:108"
      >
        Call 108
      </a>
      {canReport ? (
        <form
          id="breakdown"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const file = data.get("photo");
            const latitude = Number(data.get("latitude"));
            const longitude = Number(data.get("longitude"));
            if (!(file instanceof File) || file.size === 0) {
              setError("Add a photo");
              return;
            }
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
              setError("Add the location");
              return;
            }
            setPending(true);
            setError("");
            void uploadPhoto(file).then(async (uploaded) => {
              if (!uploaded.ok) {
                setPending(false);
                setError(uploaded.error);
                return;
              }
              const reported = await reportBreakdown({
                bookingId,
                latitude,
                longitude,
                photoKey: uploaded.fileKey,
              });
              setPending(false);
              if (!reported.ok) setError(reported.error);
              else router.refresh();
            });
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Latitude
            <input className={inputClass} name="latitude" inputMode="decimal" required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Longitude
            <input className={inputClass} name="longitude" inputMode="decimal" required />
          </label>
          <button
            type="button"
            className="inline-flex min-h-11 items-center text-[0.9375rem] font-semibold text-blue"
            onClick={() => {
              navigator.geolocation.getCurrentPosition(
                (position) => {
                  const form = document.getElementById(
                    "breakdown",
                  ) as HTMLFormElement | null;
                  const lat = form?.elements.namedItem("latitude");
                  const lng = form?.elements.namedItem("longitude");
                  if (lat instanceof HTMLInputElement) {
                    lat.value = String(position.coords.latitude);
                  }
                  if (lng instanceof HTMLInputElement) {
                    lng.value = String(position.coords.longitude);
                  }
                },
                () => setError("Location was not shared. Type it in."),
              );
            }}
          >
            Use this phone&apos;s location
          </button>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Photo
            <input
              className={inputClass}
              type="file"
              name="photo"
              accept="image/jpeg,image/png"
              required
            />
          </label>
          <button className={buttonClass} type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Sending…" : "Tell the shop"}
          </button>
        </form>
      ) : null}
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </section>
  );
}

function ReviewForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const rating = Number(data.get("rating"));
        setPending(true);
        setError("");
        void reviewTrip({
          bookingId,
          rating,
          comment: String(data.get("comment") ?? ""),
        }).then((result) => {
          setPending(false);
          if (!result.ok) setError(result.error);
          else router.refresh();
        });
      }}
    >
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Review</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        One review for this completed trip.
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Rating, 1 to 5
        <input
          className={inputClass}
          name="rating"
          type="number"
          min={1}
          max={5}
          required
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Comment
        <textarea
          className="min-h-24 w-full"
          name="comment"
          maxLength={1000}
        />
      </label>
      <button className={buttonClass} type="submit" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Send the review"}
      </button>
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </form>
  );
}

export function HandoverCode({ bookingId }: { bookingId: string }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Handover code</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        Show this code at the shop. The trip starts when the partner enters it.
      </p>
      <button
        type="button"
        className={buttonClass}
        disabled={pending} aria-busy={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void handoverCode(bookingId).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setCode(result.data.code);
          });
        }}
      >
        {pending ? "Fetching the code…" : "Show the handover code"}
      </button>
      {code ? <p className="text-lg font-semibold tracking-[0.3em]">{code}</p> : null}
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </section>
  );
}

function Bill({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Bill</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        Accept the bill after the shop refunds the deposit, or open a dispute with one
        photo.
      </p>
      <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] font-medium text-navy">
        <input type="checkbox" name="deposit" />
        The deposit was refunded
      </label>
      <button
        type="button"
        className={buttonClass}
        disabled={pending} aria-busy={pending}
        onClick={() => {
          const box = document.querySelector<HTMLInputElement>("input[name=deposit]");
          if (!box?.checked) {
            setError("Confirm the deposit refund");
            return;
          }
          setPending(true);
          setError("");
          void decideBill(bookingId, { decision: "accept" }).then((result) => {
            setPending(false);
            if (!result.ok) setError(result.error);
            else router.refresh();
          });
        }}
      >
        Accept the bill
      </button>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const reason = String(data.get("reason") ?? "");
          const file = data.get("photo");
          if (!(file instanceof File) || file.size === 0) {
            setError("Add a photo");
            return;
          }
          setPending(true);
          setError("");
          void uploadPrivate(file).then(async (uploaded) => {
            if (!uploaded.ok) {
              setPending(false);
              setError(uploaded.error);
              return;
            }
            const raised = await raiseDispute({
              bookingId,
              reason,
              evidenceKeys: [uploaded.fileKey],
            });
            setPending(false);
            if (!raised.ok) setError(raised.error);
            else router.refresh();
          });
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Dispute reason
          <input className={inputClass} name="reason" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Evidence, JPEG or PNG
          <input
            className={inputClass}
            type="file"
            name="photo"
            accept="image/jpeg,image/png"
          />
        </label>
        <button type="submit" className={buttonClass} disabled={pending} aria-busy={pending}>
          Open a dispute
        </button>
      </form>
      {error ? <p className="text-[0.9375rem] leading-7 text-navy">{error}</p> : null}
    </section>
  );
}

function getPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

/** Where the person is now. A slow GPS falls back to a rougher or recent fix. */
async function currentPosition(): Promise<GeolocationPosition> {
  if (!("geolocation" in navigator)) throw new Error("No geolocation");
  try {
    return await getPosition({ enableHighAccuracy: true, timeout: 10_000 });
  } catch (error) {
    if ((error as GeolocationPositionError).code === 1) throw error; // not allowed
    return getPosition({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 });
  }
}

function SosButton({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <div id="sos" className="flex scroll-mt-24 flex-col gap-2">
      <button
        type="button"
        className={buttonClass}
        disabled={pending} aria-busy={pending}
        onClick={async () => {
          setPending(true);
          setError("");
          let position: GeolocationPosition;
          try {
            position = await currentPosition();
          } catch {
            // Never send a made-up place: the shop would go to the wrong spot.
            setPending(false);
            setError(
              "SOS was not sent: your location is not available. Call 112 now. To send SOS, allow location for this site and try again.",
            );
            return;
          }
          try {
            const result = await sendSos({
              bookingId,
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            });
            if (result.ok) router.refresh();
            else setError(`SOS was not sent: ${result.error}. Call 112 now.`);
          } catch {
            setError("SOS may not have been sent. Call 112 now, then try again.");
          }
          setPending(false);
        }}
      >
        {pending ? "Sending your location…" : "Send SOS"}
      </button>
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#fff1f2] px-3 py-2 text-sm font-medium text-[#9f1239]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

async function uploadPrivate(
  file: File,
): Promise<{ ok: true; fileKey: string } | { ok: false; error: string }> {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    return { ok: false, error: "Use a JPEG or PNG photo" };
  }
  const ticket = await presignUpload({
    kind: "documents",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    return { ok: false, error: ticket.ok ? "Unexpected upload response" : ticket.error };
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) return { ok: false, error: "The file did not upload" };
  return { ok: true, fileKey: ticket.data.fileKey };
}

async function uploadPhoto(
  file: File,
): Promise<{ ok: true; fileKey: string } | { ok: false; error: string }> {
  const ticket = await presignUpload({
    kind: "photos",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    return { ok: false, error: ticket.ok ? "Unexpected upload response" : ticket.error };
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) return { ok: false, error: "The photo did not upload" };
  return { ok: true, fileKey: ticket.data.fileKey };
}
