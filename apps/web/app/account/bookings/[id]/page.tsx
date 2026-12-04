import { Suspense } from "react";
import { Loader } from "../../../../components/loader";
import { notFound } from "next/navigation";
import { PayButton } from "../../../../components/pay";
import { PageMain, TextLink } from "../../../../components/page-main";
import { HandoverCode, TripPanel } from "../../../../components/trip-panel";
import { authed } from "../../../../lib/authed";
import { loadVehicle } from "../../../../lib/catalog";
import { formatPaise, formatWhen } from "../../../../lib/listing";
import { pageMeta } from "../../../../lib/seo";
import { readBooking, statusLabel } from "../../../../lib/trip-view";

export const metadata = pageMeta({
  title: "Booking",
  description: "Status, payment, and changes for one booking.",
  path: "/account",
  index: false,
});

export default function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loader label="Loading the booking…" />}>
      <Booking params={params} />
    </Suspense>
  );
}

async function Booking({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const result = await authed(`/bookings/${id}`, "GET");
  if (!result.ok) {
    return (
      <PageMain>
        <h1 className="text-4xl font-semibold tracking-tight text-navy">Booking</h1>
        <p className="text-lg">{result.error}</p>
        <TextLink href="/account">Your trips</TextLink>
      </PageMain>
    );
  }
  const booking = readBooking(result.body);
  if (!booking) {
    return (
      <PageMain>
        <h1 className="text-4xl font-semibold tracking-tight text-navy">Booking</h1>
        <p className="text-lg">This booking could not be read.</p>
      </PageMain>
    );
  }
  const vehicle = await loadVehicle(booking.vehicleId);
  const name =
    vehicle.status === "ok" ? `${vehicle.data.brand} ${vehicle.data.model}` : "Vehicle";
  const tone =
    booking.status === "CONFIRMED" ||
    booking.status === "ON_TRIP" ||
    booking.status === "COMPLETED"
      ? "bg-ok-soft text-ok"
      : booking.status === "INCIDENT" ||
          booking.status === "DISPUTED" ||
          booking.status === "NO_SHOW"
        ? "bg-[#fee2e2] text-[#b91c1c]"
        : "bg-sky text-blue";
  return (
    <PageMain plain narrow>
      {booking.status === "CONFIRMED" ? (
        <section className="relative flex flex-col items-center gap-3 overflow-hidden rounded-[24px] bg-linear-to-b from-[#e6f8ec] to-white px-4 pt-8 pb-8 text-center ring-1 ring-[#bbf7d0]">
          <span
            className="flex size-20 items-center justify-center rounded-full border-8 border-ok-soft bg-ok text-3xl font-black text-white"
            aria-hidden="true"
          >
            ✓
          </span>
          <h2 className="text-2xl font-black">Booking confirmed!</h2>
          <p className="text-sm text-muted">
            Your {name} is booked. Show the pickup code at the shop.
          </p>
          <p className="flex flex-col rounded-2xl bg-mist px-5 py-3">
            <span className="text-xs font-bold text-muted">Booking ID</span>
            <span className="font-extrabold break-all">{booking.id}</span>
          </p>
        </section>
      ) : null}
      {booking.status === "CONFIRMED" ? (
        <>
          <HandoverCode bookingId={booking.id} />
          <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
            <h2 className="text-lg font-extrabold">Bring to the shop</h2>
            <ul className="flex flex-col gap-2.5 text-[0.9375rem] leading-6">
              <Check>Your original driving licence</Check>
              <Check>
                {booking.price.payNowPaise > 0
                  ? `${formatPaise(booking.price.payAtPickupPaise)} to pay the shop at pickup`
                  : "The payment you agreed with the shop"}
              </Check>
              <Check>Return by {formatWhen(booking.returnAt)}</Check>
            </ul>
          </section>
        </>
      ) : null}
      {booking.status === "REQUESTED" ? (
        <section className="flex flex-col items-center gap-3 rounded-[24px] bg-linear-to-b from-sky to-white px-4 pt-8 pb-6 text-center ring-1 ring-sky-line">
          <h2 className="text-2xl font-black">Booking requested</h2>
          {booking.price.payNowPaise > 0 ? (
            <p className="max-w-md text-sm leading-6 text-muted">
              The booking fee is paid and your {name} is held while the shop accepts.
              {booking.acceptBy
                ? ` The shop has until ${formatWhen(booking.acceptBy)} to reply.`
                : null}{" "}
              We will tell you when it is confirmed.
            </p>
          ) : (
            <p className="max-w-md text-sm leading-6 text-muted">
              Your request is with the shop and your {name} is held for you. The shop will
              call you to confirm and agree the payment. They may ask for an advance.
            </p>
          )}
          <ol className="mt-1 flex w-full max-w-sm flex-col gap-2 text-left text-sm">
            <Stage state="done">
              {booking.price.payNowPaise > 0 ? "Booking fee paid" : "Request sent"}
            </Stage>
            <Stage state="now">
              {booking.price.payNowPaise > 0 ? "Shop accepts" : "Shop calls you and confirms"}
            </Stage>
            <Stage state="next">Pickup, {formatWhen(booking.pickupAt)}</Stage>
          </ol>
          {booking.price.payNowPaise > 0 ? (
            <p className="rounded-xl bg-ok-soft px-4 py-2.5 text-sm text-ok">
              If the shop says no or does not reply in time, the whole{" "}
              {formatPaise(booking.price.payNowPaise)} comes back to you.
            </p>
          ) : null}
        </section>
      ) : null}
      {booking.status === "PAYMENT_PENDING" && booking.holdExpiresAt ? (
        <p className="rounded-2xl bg-[#fef9c3] px-4 py-3 text-sm leading-6 text-[#854d0e]">
          Your {name} is held for you until {formatWhen(booking.holdExpiresAt)}. Pay the
          booking fee before then to keep it.
        </p>
      ) : null}
      <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
        <span
          className={`self-start rounded-full px-3 py-1 text-xs font-extrabold ${tone}`}
        >
          {statusLabel(booking.status)}
        </span>
        <h1 className="text-3xl font-black tracking-tight text-navy">{name}</h1>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl border border-line p-1.5">
          <p className="flex flex-col rounded-xl bg-mist px-3 py-2.5">
            <span className="text-xs font-bold text-muted">Pickup</span>
            <span className="text-sm font-bold">{formatWhen(booking.pickupAt)}</span>
          </p>
          <span
            aria-hidden="true"
            className="flex size-8 items-center justify-center rounded-full bg-navy-deep text-sm text-white"
          >
            →
          </span>
          <p className="flex flex-col rounded-xl bg-mist px-3 py-2.5 text-right">
            <span className="text-xs font-bold text-muted">Return</span>
            <span className="text-sm font-bold">{formatWhen(booking.returnAt)}</span>
          </p>
        </div>
        {booking.status === "PAYMENT_PENDING" ? (
          <p className="text-sm leading-6 text-muted">
            The booking fee is {formatPaise(booking.price.payNowPaise)}. The booking moves
            on when the bank confirms the payment.
          </p>
        ) : null}
      </section>
      <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
        <h2 className="text-lg font-extrabold">Price details</h2>
        <ul className="flex flex-col divide-y divide-line text-sm">
          {booking.price.lines.map((line) => (
            <li
              key={line.code}
              className="flex items-baseline justify-between gap-4 py-2.5"
            >
              <span>
                {line.label}
                <span className="block text-xs text-muted">{line.detail}</span>
              </span>
              <span className="font-bold">{formatPaise(line.paise)}</span>
            </li>
          ))}
        </ul>
      </section>
      {booking.status === "PAYMENT_PENDING" ? (
        <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
          <p className="flex items-baseline justify-between rounded-2xl bg-sky px-4 py-3">
            <span className="font-bold">Pay now, booking fee</span>
            <span className="text-2xl font-black">
              {formatPaise(booking.price.payNowPaise)}
            </span>
          </p>
          <p className="flex justify-between px-1 text-sm text-muted">
            <span>Pay the shop at pickup</span>
            <span className="font-bold text-navy">
              {formatPaise(booking.price.payAtPickupPaise)}
            </span>
          </p>
          <PayButton
            bookingId={booking.id}
            label={`Pay ${formatPaise(booking.price.payNowPaise)}`}
          />
          <p className="text-sm leading-6 text-muted">
            Cancel well before pickup and the fee is refunded.{" "}
            <TextLink href="/refunds">Refunds and cancellation</TextLink>
          </p>
        </section>
      ) : null}
      <TripPanel
        bookingId={booking.id}
        status={booking.status}
        pendingFeePaise={booking.pendingFeePaise}
      />
      <TextLink href="/account">← Your trips</TextLink>
    </PageMain>
  );
}

function Check({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ok-soft text-xs font-black text-ok"
      >
        ✓
      </span>
      {children}
    </li>
  );
}

/** One step of the request timeline. State is shown by the mark and the weight, not colour alone. */
function Stage({
  state,
  children,
}: {
  state: "done" | "now" | "next";
  children: React.ReactNode;
}) {
  const mark = state === "done" ? "✓" : state === "now" ? "…" : "";
  const tone =
    state === "done"
      ? "bg-ok-soft text-ok"
      : state === "now"
        ? "bg-sky text-blue ring-1 ring-sky-line"
        : "bg-mist text-muted";
  return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5">
      <span
        aria-hidden="true"
        className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${tone}`}
      >
        {mark}
      </span>
      <span className={state === "now" ? "font-bold text-navy" : "text-navy"}>
        {children}
        {state === "now" ? <span className="sr-only"> (in progress)</span> : null}
        {state === "done" ? <span className="sr-only"> (done)</span> : null}
      </span>
    </li>
  );
}
