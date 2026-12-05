import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import type { BookingStatus } from "@drivekhom/shared";
import { AccountFrame } from "../../components/account-frame";
import { Icon } from "../../components/brand";
import { RowsLoader } from "../../components/loader";
import { ART } from "../../components/result-card";
import { loadVehicle } from "../../lib/catalog";
import { myBookings } from "../../lib/customer";
import { formatPaise, vehiclePath, type Listing } from "../../lib/listing";
import {
  directionsUrl,
  returnClock,
  shortDay,
  startsIn,
  timeOfDay,
  tripLength,
  tripProgress,
} from "../../lib/trip-time";
import { pageMeta } from "../../lib/seo";
import { statusLabel, type TripBooking } from "../../lib/trip-view";

export const metadata = pageMeta({
  title: "Your trips",
  description: "Bookings you make as a customer.",
  path: "/account",
  index: false,
});

type Tab = "upcoming" | "past" | "cancelled";

const GROUP: Record<BookingStatus, Tab | "live"> = {
  PAYMENT_PENDING: "upcoming",
  REQUESTED: "upcoming",
  CONFIRMED: "upcoming",
  ON_TRIP: "live",
  RETURNED: "past",
  COMPLETED: "past",
  NO_SHOW: "past",
  INCIDENT: "past",
  DISPUTED: "past",
  CANCELLED: "cancelled",
  REJECTED: "cancelled",
  EXPIRED: "cancelled",
};

const TONE: Partial<Record<BookingStatus, string>> = {
  CONFIRMED: "bg-[#dcfce7] text-[#047857]",
  REQUESTED: "bg-[#fff4dc] text-[#b45309]",
  PAYMENT_PENDING: "bg-[#fff4dc] text-[#b45309]",
  COMPLETED: "bg-[#e6f8ec] text-[#15803d]",
  RETURNED: "bg-[#e3f8f4] text-[#0f766e]",
};

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <AccountFrame
      current="trips"
      title="Your trips"
      aside={
        <Link
          href="/search"
          aria-label="Book a vehicle"
          className="flex size-10 items-center justify-center rounded-full bg-blue text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.8)] hover:bg-ink sm:w-auto sm:gap-2 sm:px-4 sm:text-sm sm:font-bold"
        >
          <Icon name="plus" className="size-5" />
          <span className="hidden sm:inline">Book a vehicle</span>
        </Link>
      }
    >
      <Suspense fallback={<RowsLoader label="Loading your trips…" count={2} />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </AccountFrame>
  );
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const asked = (await searchParams).tab;
  // The trip labels ("in 3 days", "5 h left") read the clock, so render at request time.
  await connection();
  const bookings = await myBookings();
  const vehicles = new Map<string, Listing>();
  if (bookings) {
    const ids = [...new Set(bookings.map((booking) => booking.vehicleId))];
    const loaded = await Promise.all(ids.map((id) => loadVehicle(id)));
    loaded.forEach((row) => {
      if (row.status === "ok") vehicles.set(row.data.id, row.data);
    });
  }
  const live = bookings?.filter((booking) => GROUP[booking.status] === "live") ?? [];
  const counts: Record<Tab, number> = { upcoming: 0, past: 0, cancelled: 0 };
  for (const booking of bookings ?? []) {
    const group = GROUP[booking.status];
    if (group !== "live") counts[group] += 1;
  }
  const tab: Tab =
    asked === "past" || asked === "cancelled" || asked === "upcoming"
      ? asked
      : counts.upcoming === 0 && counts.past > 0
        ? "past"
        : "upcoming";
  const shown = (bookings ?? [])
    .filter((booking) => GROUP[booking.status] === tab)
    .sort((left, right) =>
      tab === "upcoming"
        ? Date.parse(left.pickupAt) - Date.parse(right.pickupAt)
        : Date.parse(right.pickupAt) - Date.parse(left.pickupAt),
    );
  const fresh = bookings !== null && bookings.length === 0;

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-label="Your trips">
      {bookings === null ? (
        <p
          role="alert"
          className="rounded-2xl bg-[#fff1f2] px-4 py-3 text-sm leading-6 text-[#9f1239]"
        >
          <span className="block font-semibold">Trips could not be loaded</span>
          <span className="mt-1 block">Try again in a minute.</span>
        </p>
      ) : fresh ? (
        <>
          <FirstRide />
          <Steps />
        </>
      ) : (
        <>
          {live.map((booking) => (
            <LiveTrip
              key={booking.id}
              booking={booking}
              vehicle={vehicles.get(booking.vehicleId)}
            />
          ))}
          <nav
            aria-label="Trips"
            className="flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none] max-sm:gap-1 max-sm:rounded-[14px] max-sm:border-0 max-sm:bg-[#e9eef6] max-sm:p-1"
          >
            {(
              [
                ["upcoming", "Upcoming"],
                ["past", "Past"],
                ["cancelled", "Cancelled"],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <Link
                key={id}
                href={`/account?tab=${id}`}
                scroll={false}
                aria-current={tab === id ? "page" : undefined}
                className={`relative inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 text-[0.9375rem] max-sm:min-h-10 max-sm:flex-1 max-sm:rounded-[11px] max-sm:text-sm sm:after:absolute sm:after:inset-x-0 sm:after:-bottom-px sm:after:h-[3px] sm:after:rounded-full ${
                  tab === id
                    ? "font-extrabold text-blue max-sm:bg-white max-sm:shadow-[0_2px_8px_rgba(9,38,91,0.08)] sm:after:bg-blue"
                    : "font-semibold text-muted hover:text-navy"
                }`}
              >
                {label}
                {counts[id] ? (
                  <span
                    className={`rounded-full px-1.5 text-xs leading-5 font-bold ${
                      tab === id ? "bg-sky text-blue" : "bg-[#eef2f8] text-muted"
                    }`}
                  >
                    {counts[id]}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-[20px] border border-line bg-white px-6 py-10 text-center">
              <p className="text-base font-bold">
                {tab === "upcoming"
                  ? "No upcoming trips"
                  : tab === "past"
                    ? "No past trips yet"
                    : "Nothing cancelled"}
              </p>
              {tab === "upcoming" ? (
                <Link
                  href="/search"
                  className="mt-1 inline-flex min-h-11 items-center rounded-xl bg-blue px-5 text-sm font-bold text-white"
                >
                  Find a vehicle
                </Link>
              ) : null}
            </div>
          ) : (
            <ul className="grid gap-3 xl:grid-cols-2">
              {shown.map((booking) => (
                <li key={booking.id}>
                  <TripRow booking={booking} vehicle={vehicles.get(booking.vehicleId)} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function FirstRide() {
  return (
    <div className="relative overflow-hidden rounded-[24px] bg-linear-to-r from-[#0b2a6b] via-[#0a4fd0] to-[#2d8cff] p-5 text-white sm:p-7">
      <span className="absolute -top-3 -right-5 flex size-28 items-center justify-center rounded-full bg-white p-3 shadow-[0_0_0_10px_rgba(255,255,255,0.15)] sm:top-1/2 sm:right-6 sm:size-40 sm:-translate-y-1/2 sm:p-5">
        <Image
          src={ART.scooter!.src}
          alt=""
          width={330}
          height={345}
          className="h-full w-full object-contain"
        />
      </span>
      <h2 className="max-w-[12rem] text-[1.375rem] leading-tight font-extrabold tracking-tight italic sm:max-w-none sm:text-2xl">
        Ready for your first ride?
      </h2>
      <p className="mt-1.5 max-w-[13rem] text-sm text-white/85 sm:max-w-md sm:text-[0.9375rem]">
        Pick a place and dates. Verified shops in Guwahati are waiting.
      </p>
      <Link
        href="/search"
        className="relative mt-4 inline-flex min-h-12 items-center gap-2 rounded-[14px] bg-white px-5 text-[0.9375rem] font-bold text-blue shadow-[0_10px_24px_-10px_rgba(0,0,0,0.4)] hover:bg-sky"
      >
        <Icon name="search" className="size-5" />
        Find a vehicle in Guwahati
      </Link>
    </div>
  );
}

function Steps() {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight">
        Three steps to your first ride
      </h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        <Step
          state="done"
          number={1}
          title="Account made"
          text="Sign in with your phone and password"
        />
        <Step
          state="now"
          number={2}
          title="Book a vehicle"
          text="Free to book. The shop calls you to confirm"
          action={{ href: "/search", label: "Find a vehicle" }}
        />
        <Step
          state="next"
          number={3}
          title="Show your licence at pickup"
          text="The shop checks your original driving licence"
        />
      </ol>
    </section>
  );
}

function Step({
  state,
  number,
  title,
  text,
  action,
}: {
  state: "done" | "now" | "next";
  number: number;
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <li
      className={`grid grid-cols-[2rem_1fr] items-center gap-x-3 gap-y-0.5 rounded-[18px] border p-3.5 sm:flex sm:flex-col sm:items-start sm:gap-1.5 sm:p-4 ${
        state === "now" ? "border-sky-line bg-[#f4f8ff]" : "border-line bg-white"
      }`}
    >
      <span
        aria-hidden="true"
        className={`row-span-2 flex size-8 items-center justify-center rounded-full text-sm font-extrabold sm:mb-1 ${
          state === "done"
            ? "bg-[#22c55e] text-white"
            : state === "now"
              ? "bg-blue text-white"
              : "bg-[#eef2f8] text-muted"
        }`}
      >
        {state === "done" ? <Icon name="check" className="size-4" /> : number}
      </span>
      <span className="font-bold">
        {title}
        {state === "done" ? <span className="sr-only"> (done)</span> : null}
      </span>
      <span className="text-[max(0.8125rem,12px)] text-muted max-sm:col-start-2">
        {text}
      </span>
      {action ? (
        <Link
          href={action.href}
          className="text-sm font-bold text-blue hover:underline max-sm:col-start-2"
        >
          {action.label} →
        </Link>
      ) : null}
    </li>
  );
}

function vehicleName(vehicle?: Listing): string {
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : "Your vehicle";
}

/** The trip on the road now: time left, a bar for how much has passed, and quick help. */
function LiveTrip({ booking, vehicle }: { booking: TripBooking; vehicle?: Listing }) {
  const left = returnClock(booking.returnAt);
  const passed = Math.round(tripProgress(booking) * 100);
  return (
    <section
      aria-label="Trip on the road"
      className={`relative isolate flex flex-col gap-3 overflow-hidden rounded-[22px] p-4 text-white sm:p-5 ${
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
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-extrabold backdrop-blur-sm">
          <span className="size-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
          {left.late ? "Overdue" : "On trip now"}
        </span>
        <span className="text-sm font-bold">
          {left.late ? `${left.text} late` : `${left.text} left`}
        </span>
      </div>
      <div>
        <p className="text-2xl leading-tight font-extrabold drop-shadow-sm">{vehicleName(vehicle)}</p>
        <p className="mt-0.5 text-[0.8125rem] text-white/85">
          Back{vehicle ? ` at ${vehicle.partner.shopName}` : ""} by{" "}
          {shortDay(booking.returnAt)}, {timeOfDay(booking.returnAt)}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Trip time used"
        aria-valuenow={passed}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 overflow-hidden rounded-full bg-white/30"
      >
        <div className="h-full rounded-full bg-white" style={{ width: `${passed}%` }} />
      </div>
      <div className="flex gap-2">
        <Link
          href={`/account/bookings/${booking.id}`}
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-[#047857] sm:flex-none sm:px-6"
        >
          Show trip
        </Link>
        {vehicle ? (
          <a
            href={directionsUrl(vehicle.pickupPoint)}
            target="_blank"
            rel="noreferrer"
            aria-label="Directions to the return point"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/20 px-3.5 text-sm font-bold hover:bg-white/30"
          >
            <Icon name="route" className="size-[1.1rem]" />
            <span className="hidden sm:inline">Directions</span>
          </a>
        ) : null}
        <Link
          href={`/account/bookings/${booking.id}#sos`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#fee2e2] px-4 text-sm font-extrabold text-[#dc2626]"
        >
          SOS
        </Link>
      </div>
    </section>
  );
}

/** One trip in the list. The whole card opens the trip. */
function TripRow({ booking, vehicle }: { booking: TripBooking; vehicle?: Listing }) {
  const art = ART[vehicle?.type ?? "scooter"] ?? ART.scooter!;
  const photo = vehicle?.photos[0];
  const group = GROUP[booking.status];
  const upcoming = group === "upcoming";
  return (
    <article
      className={`relative flex items-center gap-3.5 rounded-[20px] bg-white p-3 shadow-[0_1px_2px_rgba(9,38,91,0.06),0_6px_18px_rgba(9,38,91,0.05)] ring-1 ring-line/60 transition hover:ring-sky-line ${
        group === "cancelled" ? "opacity-75" : ""
      }`}
    >
      <span className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-linear-to-br from-[#eef4ff] to-[#dbe7fb] sm:size-20">
        {photo ? (
          <Image
            src={photo.url}
            alt=""
            width={160}
            height={160}
            sizes="5rem"
            className="h-full w-full object-cover"
          />
        ) : (
          <Image
            src={art.src}
            alt=""
            width={art.width}
            height={art.height}
            sizes="5rem"
            className="max-h-[80%] w-[80%] object-contain mix-blend-multiply"
          />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${TONE[booking.status] ?? "bg-mist text-muted"}`}
          >
            {statusLabel(booking.status)}
          </span>
          {upcoming ? (
            <span className="text-[11px] font-bold text-muted">
              {startsIn(booking.pickupAt)}
            </span>
          ) : null}
        </span>
        <Link
          href={`/account/bookings/${booking.id}`}
          className="max-w-full truncate text-[0.9375rem] font-extrabold text-navy after:absolute after:inset-0 after:rounded-[20px] after:content-[''] sm:text-base"
        >
          {vehicleName(vehicle)}
        </Link>
        <span className="text-[0.8125rem] text-muted">
          {shortDay(booking.pickupAt)}, {timeOfDay(booking.pickupAt)} →{" "}
          {shortDay(booking.returnAt)} · {tripLength(booking)}
        </span>
        {vehicle || (upcoming && booking.price.payAtPickupPaise > 0) ? (
          <span className="max-w-full truncate text-[0.8125rem] text-muted">
            {vehicle ? vehicle.partner.shopName : ""}
            {upcoming && booking.price.payAtPickupPaise > 0
              ? `${vehicle ? " · " : ""}${formatPaise(booking.price.payAtPickupPaise)} at pickup`
              : ""}
          </span>
        ) : null}
      </span>
      {group === "past" && vehicle ? (
        <Link
          href={vehiclePath(vehicle)}
          className="relative z-10 inline-flex min-h-10 shrink-0 items-center rounded-xl bg-sky px-3 text-[0.8125rem] font-bold text-blue hover:bg-sky-line"
        >
          Book again
        </Link>
      ) : (
        <Icon name="chevron" className="size-5 shrink-0 text-[#94a3b8]" />
      )}
    </article>
  );
}
