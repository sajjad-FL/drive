import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { BookingStatus } from "@drivekhom/shared";
import { Icon, type IconName } from "../../../../components/brand";
import { Loader } from "../../../../components/loader";
import { notFound } from "next/navigation";
import { PayButton } from "../../../../components/pay";
import { PageMain, TextLink } from "../../../../components/page-main";
import { ART } from "../../../../components/result-card";
import { HandoverCode, SosCard, TripPanel } from "../../../../components/trip-panel";
import { authed } from "../../../../lib/authed";
import { loadVehicle } from "../../../../lib/catalog";
import { formatPaise, formatWhen, type Listing } from "../../../../lib/listing";
import { pageMeta } from "../../../../lib/seo";
import {
  calendarLink,
  directionsUrl,
  longDay,
  returnClock,
  startsIn,
  timeOfDay,
  tripProgress,
} from "../../../../lib/trip-time";
import { readBooking, statusLabel, type TripBooking } from "../../../../lib/trip-view";

export const metadata = pageMeta({
  title: "Booking",
  description: "Status, payment, and changes for one booking.",
  path: "/account",
  index: false,
});

const ENDED = new Set<BookingStatus>(["CANCELLED", "REJECTED", "EXPIRED"]);

const CHIP: Partial<Record<BookingStatus, string>> = {
  CONFIRMED: "bg-[#dcfce7] text-[#047857]",
  ON_TRIP: "bg-[#dcfce7] text-[#047857]",
  COMPLETED: "bg-[#dcfce7] text-[#047857]",
  RETURNED: "bg-[#e3f8f4] text-[#0f766e]",
  REQUESTED: "bg-[#fff4dc] text-[#b45309]",
  PAYMENT_PENDING: "bg-[#fff4dc] text-[#b45309]",
  INCIDENT: "bg-[#fee2e2] text-[#b91c1c]",
  DISPUTED: "bg-[#fee2e2] text-[#b91c1c]",
  NO_SHOW: "bg-[#fee2e2] text-[#b91c1c]",
};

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
  // Countdowns and "in 3 days" read the clock, so render at request time.
  await connection();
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
  const loaded = await loadVehicle(booking.vehicleId);
  const vehicle = loaded.status === "ok" ? loaded.data : undefined;
  const name = vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle";
  const onTrip = booking.status === "ON_TRIP" || booking.status === "INCIDENT";
  const ahead = booking.status === "REQUESTED" || booking.status === "CONFIRMED";

  return (
    <PageMain plain narrow>
      <div className="flex flex-col gap-4">
        {onTrip ? (
          <TopBar title={name} status={booking.status} />
        ) : (
          <Hero booking={booking} vehicle={vehicle} name={name} />
        )}

        {/* What matters right now comes first. */}
        {onTrip ? <Countdown booking={booking} /> : null}
        {booking.status === "CONFIRMED" ? <HandoverCode bookingId={booking.id} /> : null}
        {booking.status === "REQUESTED" ? <Waiting booking={booking} name={name} /> : null}
        {booking.status === "PAYMENT_PENDING" ? <PayFee booking={booking} name={name} /> : null}
        {ENDED.has(booking.status) ? <Ended status={booking.status} /> : null}

        {onTrip ? null : <When booking={booking} vehicle={vehicle} />}

        {vehicle && !ENDED.has(booking.status) ? (
          <QuickActions booking={booking} vehicle={vehicle} name={name} onTrip={onTrip} />
        ) : null}

        {onTrip ? <SosCard bookingId={booking.id} /> : null}

        {ahead ? <BringAlong booking={booking} /> : null}

        {ENDED.has(booking.status) ? null : <Steps status={booking.status} />}

        <PriceDetails booking={booking} />

        <TripPanel
          bookingId={booking.id}
          status={booking.status}
          pendingFeePaise={booking.pendingFeePaise}
          review={booking.review}
        />
        <p className="pt-1 text-center text-xs text-muted">
          Booking ID <span className="font-semibold break-all text-navy">{booking.id}</span>
        </p>
      </div>
    </PageMain>
  );
}

function BackLink() {
  return (
    <Link
      href="/account"
      aria-label="Back to your trips"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-navy shadow-[0_1px_4px_rgba(9,38,91,0.12)] hover:bg-mist"
    >
      <Icon name="back" className="size-5" />
    </Link>
  );
}

function StatusChip({ status, extra }: { status: BookingStatus; extra?: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
        CHIP[status] ?? "bg-mist text-muted"
      }`}
    >
      {statusLabel(status)}
      {extra ? ` · ${extra}` : ""}
    </span>
  );
}

/** On the road the countdown leads, so the top is only a slim bar. */
function TopBar({ title, status }: { title: string; status: BookingStatus }) {
  return (
    <div className="flex items-center gap-3">
      <BackLink />
      <div className="flex min-w-0 flex-col">
        <h1 className="truncate text-xl font-extrabold tracking-tight text-navy">{title}</h1>
        <StatusChip status={status} />
      </div>
    </div>
  );
}

function Hero({
  booking,
  vehicle,
  name,
}: {
  booking: TripBooking;
  vehicle?: Listing;
  name: string;
}) {
  const photo = vehicle?.photos[0];
  const art = ART[vehicle?.type ?? "scooter"] ?? ART.scooter!;
  const extra =
    booking.status === "CONFIRMED" || booking.status === "REQUESTED"
      ? startsIn(booking.pickupAt)
      : undefined;
  return (
    <section className="relative isolate flex h-48 flex-col justify-between overflow-hidden rounded-[24px] bg-linear-to-br from-[#0b2a6b] via-[#0a4fd0] to-[#5aa2ff] p-3 sm:h-60 sm:p-4">
      {photo ? (
        <Image
          src={photo.url}
          alt=""
          fill
          priority
          sizes="(min-width: 640px) 40rem, 100vw"
          className="-z-20 object-cover"
        />
      ) : (
        <Image
          src={art.src}
          alt=""
          width={art.width}
          height={art.height}
          priority
          className="absolute top-4 right-4 -z-20 h-[70%] w-auto object-contain mix-blend-multiply"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-b from-black/10 via-transparent to-black/65"
      />
      <BackLink />
      <div className="flex flex-col gap-1.5 text-white">
        <StatusChip status={booking.status} extra={extra} />
        <h1 className="text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl">
          {name}
        </h1>
        {vehicle ? (
          <p className="text-[0.8125rem] text-white/85">{vehicle.partner.shopName}</p>
        ) : null}
      </div>
    </section>
  );
}

function Countdown({ booking }: { booking: TripBooking }) {
  const left = returnClock(booking.returnAt);
  const passed = Math.round(tripProgress(booking) * 100);
  return (
    <section
      aria-label="Time left"
      className={`relative isolate flex flex-col gap-2 overflow-hidden rounded-[22px] p-5 text-white ${
        left.late
          ? "bg-[#be123c] shadow-[0_14px_30px_-14px_rgba(190,18,60,0.7)]"
          : "bg-[#047857] shadow-[0_14px_30px_-14px_rgba(4,120,87,0.7)]"
      }`}
    >
      <Image
        src="/art/road-photo-680.webp"
        alt=""
        fill
        sizes="(min-width: 640px) 40rem, 100vw"
        className="-z-20 object-cover"
      />
      <span
        aria-hidden="true"
        className={`absolute inset-0 -z-10 bg-linear-to-r ${
          left.late
            ? "from-[#881337]/95 via-[#be123c]/75 to-[#e11d48]/15"
            : "from-[#064e3b]/95 via-[#047857]/72 to-[#10b981]/15"
        }`}
      />
      <p className="text-[0.8125rem] font-semibold text-white/85">
        {left.late ? "Return is late by" : "Time left"}
      </p>
      <p className="text-[2.25rem] leading-none font-black tracking-tight tabular-nums">
        {left.text}
      </p>
      <div
        role="progressbar"
        aria-label="Trip time used"
        aria-valuenow={passed}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/30"
      >
        <div className="h-full rounded-full bg-white" style={{ width: `${passed}%` }} />
      </div>
      <p className="text-[0.8125rem] text-white/90">
        Return by {longDay(booking.returnAt)}, {timeOfDay(booking.returnAt)}
        {left.late ? ". A late fee is running." : ". A late fee applies after this."}
      </p>
    </section>
  );
}

function Waiting({ booking, name }: { booking: TripBooking; name: string }) {
  return (
    <section className="flex items-start gap-3 rounded-[20px] border border-[#fde68a] bg-[#fffbeb] p-4">
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fef3c7] text-[#b45309]"
      >
        <Icon name="clock" className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-[0.9375rem] font-extrabold text-[#92400e]">
          The shop will confirm soon
        </h2>
        <p className="text-[0.8125rem] leading-5 text-[#92400e]/85">
          Your {name} is held for you. The shop will call you to confirm and agree the
          payment.
          {booking.acceptBy ? ` They have until ${formatWhen(booking.acceptBy)}.` : ""}
        </p>
      </div>
    </section>
  );
}

function PayFee({ booking, name }: { booking: TripBooking; name: string }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60">
      {booking.holdExpiresAt ? (
        <p className="rounded-xl bg-[#fef9c3] px-3 py-2.5 text-[0.8125rem] leading-5 text-[#854d0e]">
          Your {name} is held until {formatWhen(booking.holdExpiresAt)}. Pay the booking
          fee before then to keep it.
        </p>
      ) : null}
      <p className="flex items-baseline justify-between rounded-xl bg-sky px-4 py-3">
        <span className="font-bold">Booking fee</span>
        <span className="text-2xl font-black">{formatPaise(booking.price.payNowPaise)}</span>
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
      <p className="text-[0.8125rem] leading-5 text-muted">
        Cancel well before pickup and the fee is refunded.{" "}
        <TextLink href="/refunds">Refunds and cancellation</TextLink>
      </p>
    </section>
  );
}

function Ended({ status }: { status: BookingStatus }) {
  const text =
    status === "REJECTED"
      ? "The shop could not take this booking. Try another vehicle for the same dates."
      : status === "EXPIRED"
        ? "The shop did not reply in time, so this booking was closed."
        : "This booking was cancelled.";
  return (
    <section className="flex flex-col items-start gap-3 rounded-[20px] bg-white p-4 ring-1 ring-line">
      <p className="text-[0.9375rem] leading-6 text-navy">{text}</p>
      <Link
        href="/search"
        className="inline-flex min-h-11 items-center rounded-xl bg-blue px-5 text-sm font-bold text-white hover:bg-ink"
      >
        Find a vehicle
      </Link>
    </section>
  );
}

/** Pickup, return and the shop in one card. */
function When({ booking, vehicle }: { booking: TripBooking; vehicle?: Listing }) {
  return (
    <section
      aria-label="When and where"
      className="overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60"
    >
      <div className="grid grid-cols-2 divide-x divide-line">
        <Moment label="Pickup" iso={booking.pickupAt} />
        <Moment label="Return" iso={booking.returnAt} />
      </div>
      {vehicle ? (
        <div className="flex items-center gap-3 border-t border-line px-4 py-3">
          <Icon name="pin" className="size-5 shrink-0 text-blue" />
          <div className="flex min-w-0 flex-col">
            <span className="text-[0.875rem] font-bold text-navy">
              {vehicle.pickupPoint.name}
            </span>
            <span className="text-[0.8125rem] text-muted">
              {vehicle.pickupPoint.address}
            </span>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Moment({ label, iso }: { label: string; iso: string }) {
  return (
    <p className="flex flex-col px-4 py-3">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className="text-[0.9375rem] font-extrabold text-navy">{longDay(iso)}</span>
      <span className="text-[0.8125rem] text-muted">{timeOfDay(iso)}</span>
    </p>
  );
}

function QuickActions({
  booking,
  vehicle,
  name,
  onTrip,
}: {
  booking: TripBooking;
  vehicle: Listing;
  name: string;
  onTrip: boolean;
}) {
  const place = `${vehicle.pickupPoint.name}, ${vehicle.pickupPoint.address}`;
  const items: { label: string; icon: IconName; href: string; external?: boolean; file?: string }[] = [
    {
      label: onTrip ? "Return point" : "Directions",
      icon: "route",
      href: directionsUrl(vehicle.pickupPoint),
      external: true,
    },
    onTrip || booking.status === "RETURNED" || booking.status === "COMPLETED"
      ? { label: "Help", icon: "help", href: "#help" }
      : {
          label: "Add to calendar",
          icon: "calendarAdd",
          href: calendarLink(booking, `${name} trip · ${vehicle.partner.shopName}`, place),
          file: "dwijo-trip.ics",
        },
    { label: "Price", icon: "receipt", href: "#price" },
  ];
  return (
    <nav aria-label="Trip shortcuts" className="grid grid-cols-3 gap-2.5">
      {items.map((item) => (
        <a
          key={item.label}
          href={item.href}
          download={item.file}
          target={item.external ? "_blank" : undefined}
          rel={item.external ? "noreferrer" : undefined}
          className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1.5 rounded-2xl bg-white px-1 text-center text-[0.75rem] font-bold text-navy shadow-[0_1px_2px_rgba(9,38,91,0.06)] ring-1 ring-line/60 hover:ring-sky-line"
        >
          <Icon name={item.icon} className="size-5 text-blue" />
          {item.label}
        </a>
      ))}
    </nav>
  );
}

function BringAlong({ booking }: { booking: TripBooking }) {
  return (
    <section className="flex flex-col gap-2 rounded-[20px] border border-[#fde68a] bg-[#fffbeb] p-4">
      <h2 className="text-[0.875rem] font-extrabold text-[#92400e]">Bring to the shop</h2>
      <ul className="flex flex-col gap-1.5 text-[0.8125rem] text-[#92400e]">
        <li className="flex items-center gap-2">
          <Icon name="licence" className="size-4 shrink-0" />
          Your original driving licence
        </li>
        <li className="flex items-center gap-2">
          <Icon name="receipt" className="size-4 shrink-0" />
          {booking.price.payAtPickupPaise > 0
            ? `${formatPaise(booking.price.payAtPickupPaise)} to pay the shop at pickup`
            : "The payment you agreed with the shop"}
        </li>
      </ul>
    </section>
  );
}

const STEP_INDEX: Partial<Record<BookingStatus, number>> = {
  PAYMENT_PENDING: 0,
  REQUESTED: 1,
  CONFIRMED: 2,
  ON_TRIP: 3,
  INCIDENT: 3,
  RETURNED: 4,
  COMPLETED: 4,
  DISPUTED: 4,
};

/** Where the trip is: request, confirm, pickup, return. */
function Steps({ status }: { status: BookingStatus }) {
  const reached = STEP_INDEX[status] ?? 0;
  const steps = ["Request sent", "Shop confirmed", "Picked up", "Returned"];
  return (
    <section className="rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60">
      <h2 className="sr-only">Trip progress</h2>
      <ol className="flex flex-col">
        {steps.map((label, index) => {
          const done = index < reached;
          const now = index === reached;
          const last = index === steps.length - 1;
          return (
            <li key={label} className="grid grid-cols-[1.5rem_1fr] gap-x-3">
              <span className="flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className={`flex size-6 items-center justify-center rounded-full text-[11px] font-black ${
                    done
                      ? "bg-blue text-white"
                      : now
                        ? "bg-white text-blue ring-2 ring-blue"
                        : "bg-[#e2e8f0] text-[#94a3b8]"
                  }`}
                >
                  {done ? <Icon name="check" className="size-3.5" /> : index + 1}
                </span>
                {last ? null : (
                  <span
                    aria-hidden="true"
                    className={`my-1 w-0.5 flex-1 rounded-full ${done ? "bg-blue" : "bg-[#e2e8f0]"}`}
                  />
                )}
              </span>
              <span
                className={`pt-0.5 text-[0.875rem] ${last ? "" : "pb-4"} ${
                  done || now ? "font-bold text-navy" : "text-[#94a3b8]"
                }`}
              >
                {label}
                {now ? <span className="ml-2 text-xs font-semibold text-blue">Next</span> : null}
                {done ? <span className="sr-only"> (done)</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function PriceDetails({ booking }: { booking: TripBooking }) {
  const total = booking.price.payNowPaise + booking.price.payAtPickupPaise;
  return (
    <details
      id="price"
      className="group scroll-mt-24 rounded-[20px] bg-white shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
        <span className="text-[0.9375rem] font-bold text-navy">Price details</span>
        <span className="flex items-center gap-2">
          <span className="text-[0.9375rem] font-extrabold text-navy">
            {formatPaise(total)}
          </span>
          <Icon
            name="down"
            className="size-5 text-[#94a3b8] transition-transform group-open:rotate-180"
          />
        </span>
      </summary>
      <ul className="mx-4 flex flex-col divide-y divide-line border-t border-line pb-2 text-sm">
        {booking.price.lines.map((line) => (
          <li key={line.code} className="flex items-baseline justify-between gap-4 py-2.5">
            <span>
              {line.label}
              <span className="block text-xs text-muted">{line.detail}</span>
            </span>
            <span className="font-bold">{formatPaise(line.paise)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
