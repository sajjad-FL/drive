import { Suspense } from "react";
import { Loader } from "../../../../components/loader";
import { notFound } from "next/navigation";
import { PayButton } from "../../../../components/pay";
import { PageMain, TextLink } from "../../../../components/page-main";
import { TripPanel } from "../../../../components/trip-panel";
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
        <PayButton
          bookingId={booking.id}
          label={`Pay ${formatPaise(booking.price.payNowPaise)}`}
        />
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
