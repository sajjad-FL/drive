import { Suspense } from "react";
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
    <Suspense
      fallback={
        <p className="mx-auto max-w-lg px-4 py-8 text-lg">Loading the booking…</p>
      }
    >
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
  return (
    <PageMain>
      {booking.status === "CONFIRMED" ? (
        <section className="flex flex-col items-center gap-3 rounded-3xl bg-white px-4 py-8 text-center shadow-sm">
          <span
            className="flex size-20 items-center justify-center rounded-full bg-green-600 text-4xl font-bold text-white"
            aria-hidden="true"
          >
            ✓
          </span>
          <h2 className="text-2xl font-semibold">Booking confirmed</h2>
          <p className="text-sm text-navy/70">Booking ID</p>
          <p className="rounded-2xl bg-mist px-4 py-3 font-semibold break-all">
            {booking.id}
          </p>
          <TextLink href={`/account/bookings/${booking.id}`}>View booking</TextLink>
        </section>
      ) : null}
      <h1 className="text-4xl font-semibold tracking-tight text-navy">{name}</h1>
      <p className="text-lg">{statusLabel(booking.status)}</p>
      <p className="text-lg leading-7">
        {formatWhen(booking.pickupAt)} to {formatWhen(booking.returnAt)}
      </p>
      {booking.status === "PAYMENT_PENDING" ? (
        <p className="text-lg leading-7 text-navy/80">
          The booking fee is {formatPaise(booking.price.payNowPaise)}. The booking moves
          on when the bank confirms the payment.
        </p>
      ) : null}
      <ul className="flex flex-col gap-2 text-lg">
        {booking.price.lines.map((line) => (
          <li key={line.code} className="flex items-baseline justify-between gap-4">
            <span>
              {line.label}
              <span className="block text-base text-navy/70">{line.detail}</span>
            </span>
            <span className="font-semibold">{formatPaise(line.paise)}</span>
          </li>
        ))}
      </ul>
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
      <TextLink href="/account">Your trips</TextLink>
    </PageMain>
  );
}
