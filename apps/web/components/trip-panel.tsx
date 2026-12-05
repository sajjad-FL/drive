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
import type { TripReview } from "../lib/trip-view";
import { Icon, type IconName } from "./brand";
import { openCheckout } from "./pay";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const inputClass = "w-full";

export function TripPanel({
  bookingId,
  status,
  pendingFeePaise,
  review = null,
}: {
  bookingId: string;
  status: string;
  pendingFeePaise?: number;
  /** The review already sent for this trip, if any. */
  review?: TripReview | null;
}) {
  const ahead = status === "REQUESTED" || status === "CONFIRMED";
  return (
    <div className="flex flex-col gap-3">
      {/* The step the trip is waiting on comes first: the bill after a return, the
          review once complete. The pickup code sits at the top of the booking page. */}
      {status === "RETURNED" ? <Bill bookingId={bookingId} /> : null}
      {status === "COMPLETED" ? <ReviewForm bookingId={bookingId} sent={review} /> : null}
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60">
        {status === "CONFIRMED" || status === "ON_TRIP" ? (
          <Row icon="clock" title="Extend the trip" hint="Keep the vehicle for longer">
            <ExtendForm bookingId={bookingId} pendingFeePaise={pendingFeePaise} />
          </Row>
        ) : null}
        {/* A free date change is offered before cancelling. */}
        {ahead ? (
          <Row icon="calendar" title="Change the date" hint="Free when asked early">
            <DateForm bookingId={bookingId} />
          </Row>
        ) : null}
        <Row
          id="help"
          icon="help"
          title="Help"
          hint={
            status === "ON_TRIP" || status === "INCIDENT"
              ? "Emergency numbers and breakdowns"
              : "Emergency numbers"
          }
        >
          <Help
            bookingId={bookingId}
            canReport={status === "ON_TRIP" || status === "INCIDENT"}
          />
        </Row>
        {ahead ? (
          <Row icon="close" title="Cancel booking" hint="Frees the vehicle for others" danger>
            <CancelForm bookingId={bookingId} />
          </Row>
        ) : null}
      </div>
    </div>
  );
}

/** One folded action under the trip. Opens in place. */
function Row({
  id,
  icon,
  title,
  hint,
  danger = false,
  children,
}: {
  id?: string;
  icon: IconName;
  title: string;
  hint: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details id={id} className="group scroll-mt-24">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 hover:bg-[#f8fafc] [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
            danger ? "bg-[#fee2e2] text-[#dc2626]" : "bg-sky text-blue"
          }`}
        >
          <Icon name={icon} className="size-[1.1rem]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={`text-[0.9375rem] font-bold ${danger ? "text-[#dc2626]" : "text-navy"}`}
          >
            {title}
          </span>
          <span className="text-[0.8125rem] text-muted">{hint}</span>
        </span>
        <Icon
          name="down"
          className="size-5 shrink-0 text-[#94a3b8] transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="px-4 pt-1 pb-4">{children}</div>
    </details>
  );
}

function CancelForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section className="flex flex-col gap-3">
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
      className="flex flex-col gap-3"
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
      className="flex flex-col gap-3"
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
    <section className="flex flex-col gap-3">
      <p className="text-[0.9375rem] leading-7 text-muted">
        For an emergency, call the national numbers. A breakdown during the trip can be
        sent to the shop with your location and one photo.
      </p>
      <a className={buttonClass} href="tel:112">
        Call 112
      </a>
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

const STAR_WORDS = ["Poor", "Fair", "Good", "Very good", "Excellent"] as const;

const STAR_PATH = "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z";

/** One review per trip. Once sent it shows read-only: no changing the stars or the text. */
function ReviewForm({ bookingId, sent }: { bookingId: string; sent: TripReview | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  // Locks the form as soon as the send succeeds, before the page reloads with the review.
  const [justSent, setJustSent] = useState<TripReview | null>(null);
  const shown = hover || rating;
  const done = sent ?? justSent;
  if (done) return <SentReview review={done} />;
  return (
    <form
      className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (rating < 1) {
          setError("Tap a star to rate the trip");
          return;
        }
        setPending(true);
        setError("");
        const comment = String(data.get("comment") ?? "").trim();
        void reviewTrip({ bookingId, rating, comment }).then((result) => {
          setPending(false);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setJustSent({ rating, comment });
          router.refresh();
        });
      }}
    >
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Review</h2>
      <p className="text-[0.9375rem] leading-7 text-muted">
        One review for this completed trip.
      </p>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-semibold text-navy">Your rating</legend>
        <div className="flex items-center gap-3">
          {/* Radios under the stars: arrow keys and screen readers work as usual. */}
          <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((value) => (
              <label
                key={value}
                onMouseEnter={() => setHover(value)}
                className="group/star relative flex size-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue"
              >
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => {
                    setRating(value);
                    setError("");
                  }}
                  className="sr-only"
                />
                <span className="sr-only">{`${value} of 5, ${STAR_WORDS[value - 1]}`}</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className={`size-9 transition-transform duration-150 group-active/star:scale-90 ${
                    value <= shown ? "fill-[#f5b301] text-[#f5b301]" : "fill-transparent text-[#cbd5e1]"
                  }`}
                  stroke="currentColor"
                  strokeWidth={1.6}
                  strokeLinejoin="round"
                >
                  <path d={STAR_PATH} />
                </svg>
              </label>
            ))}
          </div>
          <span aria-live="polite" className="text-sm font-bold text-navy">
            {shown ? STAR_WORDS[shown - 1] : <span className="font-normal text-muted">Tap a star</span>}
          </span>
        </div>
      </fieldset>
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

function SentReview({ review }: { review: TripReview }) {
  return (
    <section className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">Your review</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-ok-soft px-2.5 py-1 text-xs font-bold text-ok">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="m5 12 5 5 9-10" />
          </svg>
          Sent
        </span>
      </div>
      <p className="flex items-center gap-3">
        <span role="img" aria-label={`${review.rating} of 5 stars`} className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <svg
              key={value}
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`size-7 ${value <= review.rating ? "fill-[#f5b301] text-[#f5b301]" : "fill-transparent text-[#cbd5e1]"}`}
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinejoin="round"
            >
              <path d={STAR_PATH} />
            </svg>
          ))}
        </span>
        <span className="text-sm font-bold text-navy">{STAR_WORDS[review.rating - 1]}</span>
      </p>
      {review.comment ? (
        <p className="rounded-xl bg-mist px-4 py-3 text-[0.9375rem] leading-6 text-navy">
          {review.comment}
        </p>
      ) : null}
      <p className="text-sm text-muted">Thanks for rating this trip. A review can&apos;t be changed.</p>
    </section>
  );
}

export function HandoverCode({ bookingId }: { bookingId: string }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <section
      aria-label="Pickup code"
      className="flex flex-col items-center gap-2 rounded-[20px] border-[1.5px] border-dashed border-[#9cc0ff] bg-[#f0f6ff] px-4 py-5 text-center"
    >
      <h2 className="text-[0.75rem] font-extrabold tracking-[0.08em] text-blue uppercase">
        Pickup code
      </h2>
      {code ? (
        <p
          className="text-[2rem] leading-none font-black tracking-[0.25em] text-navy tabular-nums"
          aria-live="polite"
        >
          {code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code}
        </p>
      ) : (
        <button
          type="button"
          className={buttonClass}
          disabled={pending}
          aria-busy={pending}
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
          {pending ? "Getting the code…" : "Show the pickup code"}
        </button>
      )}
      <p className="text-[0.8125rem] leading-5 whitespace-nowrap text-muted">
        Show it at the shop to start your trip.
      </p>
      {error ? (
        <p role="alert" className="text-sm font-medium text-[#9f1239]">
          {error}
        </p>
      ) : null}
    </section>
  );
}

/** On the road: SOS first, with the emergency number beside it. */
export function SosCard({ bookingId }: { bookingId: string }) {
  return (
    <section
      aria-label="Trouble on the road"
      className="flex flex-col gap-3 rounded-[20px] border border-[#fecaca] bg-[#fef2f2] p-4"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#dc2626] text-white"
        >
          <Icon name="alert" className="size-5" />
        </span>
        <span className="flex flex-col">
          <span className="text-[0.9375rem] font-extrabold text-[#b91c1c]">
            Trouble on the road?
          </span>
          <span className="text-[0.8125rem] text-[#7f1d1d]/80">
            SOS sends your location to the shop and to us.
          </span>
        </span>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <SosButton bookingId={bookingId} />
        <a
          href="tel:112"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#fecaca] bg-white px-4 text-[0.9375rem] font-bold text-[#b91c1c]"
        >
          <Icon name="phone" className="size-4" />
          112
        </a>
      </div>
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
        Accept the bill to close the trip, or open a dispute with one photo. The advance
        was part of the rent, so nothing is refunded.
      </p>
      <button
        type="button"
        className={buttonClass}
        disabled={pending} aria-busy={pending}
        onClick={() => {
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
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#dc2626] px-5 text-[0.9375rem] font-bold text-white shadow-[0_8px_18px_-8px_rgba(220,38,38,0.8)] hover:bg-[#b91c1c] disabled:opacity-60"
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
