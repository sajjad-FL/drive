import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import type { BookingStatus } from "@drivekhom/shared";
import { AccountFrame } from "../../components/account-frame";
import { Icon } from "../../components/brand";
import { RowsLoader } from "../../components/loader";
import { ART } from "../../components/result-card";
import { loadVehicle } from "../../lib/catalog";
import { loadLicence, msUntil, myBookings, type LicenceStatus } from "../../lib/customer";
import { formatPaise, formatWhen, type Listing } from "../../lib/listing";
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
  CONFIRMED: "bg-sky text-blue",
  REQUESTED: "bg-[#fff4dc] text-[#b45309]",
  PAYMENT_PENDING: "bg-[#fff4dc] text-[#b45309]",
  COMPLETED: "bg-[#e6f8ec] text-[#15803d]",
  RETURNED: "bg-[#e3f8f4] text-[#0f766e]",
};

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <AccountFrame current="trips" title="My trips">
      <Suspense fallback={<RowsLoader label="Loading your trips…" count={2} />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </AccountFrame>
  );
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const asked = (await searchParams).tab;
  const [licence, bookings] = await Promise.all([loadLicence(), myBookings()]);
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
          <Steps licence={licence} />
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
            <ul className="flex flex-col gap-3">
              {shown.map((booking, index) => (
                <li key={booking.id}>
                  <TripRow
                    booking={booking}
                    vehicle={vehicles.get(booking.vehicleId)}
                    next={
                      tab === "upcoming" && index === 0 ? nextLabel(booking) : undefined
                    }
                  />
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

function Steps({ licence }: { licence: LicenceStatus | null | "error" }) {
  const status = licence === "error" || licence === null ? null : licence.reviewStatus;
  const licenceDone = status === "approved";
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
          text="Your phone is your login"
        />
        <Step
          state={licenceDone ? "done" : "now"}
          number={2}
          title={status === "pending" ? "Licence in review" : "Add your licence"}
          text={
            status === "pending"
              ? "We are checking it. Booking opens once it is approved."
              : status === "rejected"
                ? "It was not accepted. Send a clearer photo."
                : "Checked once, used for every trip"
          }
          action={
            licenceDone || status === "pending"
              ? undefined
              : { href: "/account/licence", label: "Add licence" }
          }
        />
        <Step
          state={licenceDone ? "now" : "next"}
          number={3}
          title="Book a vehicle"
          text="Pay the fee now, the rest at pickup"
          action={licenceDone ? { href: "/search", label: "Find a vehicle" } : undefined}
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

function LiveTrip({ booking, vehicle }: { booking: TripBooking; vehicle?: Listing }) {
  const left = msUntil(booking.returnAt);
  const hours = Math.max(0, Math.round(left / 3_600_000));
  return (
    <div className="flex flex-col gap-4 rounded-[22px] bg-linear-to-r from-[#063b2c] to-[#0f9a6a] p-5 text-white sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <span className="w-fit rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
          On trip
        </span>
        <p className="text-xl font-extrabold">
          {vehicle ? `${vehicle.brand} ${vehicle.model}` : "Your vehicle"}
        </p>
        <p className="text-sm text-white/85">
          Return by {formatWhen(booking.returnAt)}
          {left > 0 ? ` · ${hours} h left` : " · overdue"}
        </p>
      </div>
      <div className="flex gap-2">
        <Link
          href={`/account/bookings/${booking.id}`}
          className="inline-flex min-h-11 items-center rounded-xl bg-white px-5 text-sm font-bold text-[#0f6b4b]"
        >
          Show trip
        </Link>
        <Link
          href={`/account/bookings/${booking.id}#sos`}
          className="inline-flex min-h-11 items-center rounded-xl bg-[#ef4444] px-5 text-sm font-bold text-white"
        >
          SOS
        </Link>
      </div>
    </div>
  );
}

/** "Next trip · in 3 days", from the pickup time. */
function nextLabel(booking: TripBooking): string {
  const hours = msUntil(booking.pickupAt) / 3_600_000;
  if (hours <= 0) return "Next trip · pickup due";
  if (hours < 24) return `Next trip · in ${Math.max(1, Math.round(hours))} h`;
  const days = Math.round(hours / 24);
  return `Next trip · in ${days} day${days === 1 ? "" : "s"}`;
}

function TripRow({
  booking,
  vehicle,
  next,
}: {
  booking: TripBooking;
  vehicle?: Listing;
  /** Marks the first trip ahead, with a road photo behind it. */
  next?: string;
}) {
  const art = ART[vehicle?.type ?? "scooter"] ?? ART.scooter!;
  const photo = vehicle?.photos[0];
  const upcoming = GROUP[booking.status] === "upcoming";
  const rent = booking.price.lines.find((line) => line.code === "rent");
  return (
    <article
      className={`relative isolate grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3 overflow-hidden rounded-[20px] border bg-white p-3 hover:border-sky-line sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-4 ${
        next ? "border-sky-line" : "border-line"
      }`}
    >
      {next ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-3/5"
        >
          <Image
            src="/art/road-photo-wide.webp"
            alt=""
            fill
            sizes="40rem"
            className="object-cover"
          />
          <span className="absolute inset-0 bg-linear-to-r from-white via-white/80 to-white/40" />
        </span>
      ) : null}
      <span className="relative flex h-20 items-center justify-center overflow-hidden rounded-[14px] bg-linear-to-br from-[#eef4ff] to-[#dbe7fb] sm:h-24">
        {photo ? (
          <Image
            src={photo.url}
            alt=""
            width={256}
            height={192}
            sizes="8rem"
            className="h-full w-full object-cover"
          />
        ) : (
          <Image
            src={art.src}
            alt=""
            width={art.width}
            height={art.height}
            sizes="8rem"
            className="max-h-[85%] w-[85%] object-contain mix-blend-multiply"
          />
        )}
      </span>
      <span className="relative flex min-w-0 flex-col items-start gap-1">
        {next ? (
          <span className="text-[11px] font-extrabold tracking-[0.06em] text-blue uppercase">
            {next}
          </span>
        ) : null}
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${TONE[booking.status] ?? "bg-mist text-muted"}`}
        >
          {statusLabel(booking.status)}
        </span>
        <span className="truncate text-[1.0625rem] font-extrabold">
          {vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle"}
        </span>
        <span className="flex items-center gap-1.5 text-[max(0.8125rem,12px)] text-navy">
          <Icon name="calendar" className="size-4 shrink-0 text-muted" />
          {formatWhen(booking.pickupAt)} → {formatWhen(booking.returnAt)}
        </span>
        <span className="text-[max(0.8125rem,12px)] text-muted">
          {vehicle ? vehicle.partner.shopName : ""}
          {upcoming && booking.price.payAtPickupPaise > 0
            ? ` · ${formatPaise(booking.price.payAtPickupPaise)} to pay at pickup`
            : rent
              ? ` · ${rent.detail}`
              : ""}
        </span>
      </span>
      <Link
        href={`/account/bookings/${booking.id}`}
        className={`inline-flex min-h-11 items-center justify-center rounded-xl px-5 text-sm font-bold after:absolute after:inset-0 after:rounded-[20px] after:content-[''] max-sm:col-span-2 ${
          booking.status === "CONFIRMED" ? "bg-blue text-white" : "bg-sky text-blue"
        }`}
      >
        Show trip
      </Link>
    </article>
  );
}
