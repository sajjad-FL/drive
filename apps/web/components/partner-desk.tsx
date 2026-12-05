"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { pickupBalancePaise } from "@drivekhom/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { presignUpload } from "../app/account/actions";
import {
  acceptRequest,
  createVehicle,
  finishVehiclePhoto,
  handOver,
  recordReturn,
  rejectRequest,
  removeBlock,
  saveBlock,
  saveDocument,
  savePickup,
  saveShopPhoto,
  saveVehicle,
  type ActionResult,
} from "../app/partner/actions";
import { DeskIcon, Meter } from "./desk-frame";
import { LocationPicker } from "./result-map";
import { brandsFor, modelsFor, OTHER } from "../lib/vehicle-catalog";
import type {
  Desk,
  DeskBooking,
  DeskPoint,
  DeskVehicle,
  MoneyBucket,
  PartnerView,
} from "../lib/partner-desk";
import {
  formatPaise,
  kolkataIso,
  kolkataLabel,
  kolkataWall,
  rupeeInput,
  rupeesToPaise,
} from "../lib/when";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const quietClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[0.9375rem] font-semibold text-navy hover:border-sky-line disabled:opacity-60";
const inputClass = "w-full";
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const papers: { value: string; label: string }[] = [
  { value: "rental_licence", label: "Rental licence" },
  { value: "rc", label: "Registration certificate" },
  { value: "permit", label: "Permit" },
  { value: "insurance", label: "Insurance" },
  { value: "fitness", label: "Fitness" },
  { value: "puc", label: "Pollution certificate" },
];

const statusLabel: Record<string, string> = {
  PAYMENT_PENDING: "Waiting for payment",
  REQUESTED: "New request",
  CONFIRMED: "Confirmed",
  ON_TRIP: "On trip",
  RETURNED: "Returned",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
  INCIDENT: "Incident",
  DISPUTED: "Disputed",
};

/** One section of the desk at a time, picked from the side menu. */
export function PartnerDesk({
  desk,
  cars,
  rentalConsent,
  view,
  now,
}: {
  desk: Desk;
  cars: boolean;
  rentalConsent: string;
  view: PartnerView;
  /** The server's clock, so the calendar starts on the same day on both sides. */
  now: number;
}) {
  switch (view) {
    case "calendar":
      return <Calendar desk={desk} now={now} />;
    case "vehicles":
      return <Vehicles desk={desk} cars={cars} />;
    case "pickups":
      return <Pickups desk={desk} />;
    case "documents":
      return <Documents desk={desk} rentalConsent={rentalConsent} />;
    case "handover":
      return <Handovers desk={desk} />;
    case "returns":
      return <Returns desk={desk} now={now} />;
    case "earnings":
      return <Earnings earnings={desk.earnings} />;
    case "reviews":
      return <Reviews desk={desk} />;
    case "bookings":
      return <Bookings desk={desk} />;
    case "profile":
      return <StoreProfile desk={desk} />;
    default:
      return <Requests desk={desk} />;
  }
}

function Requests({ desk }: { desk: Desk }) {
  const rows = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <section id="requests" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">New requests</h2>
        {rows.length > 0 ? (
          <span className="rounded-full bg-[#fff4dc] px-3 py-1 text-xs font-bold text-[#b45309]">
            {rows.length} waiting
          </span>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <div className="flex items-center gap-3.5 rounded-2xl bg-mist p-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white text-blue shadow-[0_8px_20px_rgba(9,38,91,0.08)]">
            <Glyph className="size-6">
              <path d="M4 13h4l1.5 3h5L16 13h4" />
              <path d="M5.5 5h13L21 13v6H3v-6Z" />
            </Glyph>
          </span>
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-bold text-navy">No new requests</p>
            <p className="text-sm text-muted">
              {desk.vehicles.some((v) => v.listed && v.status === "approved")
                ? "Accept or reject bookings here."
                : "They show up here once a vehicle is live."}
            </p>
          </div>
        </div>
      ) : null}
      {rows.map((booking) => (
        <RequestCard
          key={booking.id}
          booking={booking}
          name={vehicleName(desk, booking.vehicleId)}
          type={desk.vehicles.find((v) => v.id === booking.vehicleId)?.type ?? "scooter"}
        />
      ))}
    </section>
  );
}

function RequestCard({
  booking,
  name,
  type,
}: {
  booking: DeskBooking;
  name: string;
  type: string;
}) {
  const form = useForm();
  const [rejecting, setRejecting] = useState(false);
  return (
    <article className="flex flex-col gap-3.5 rounded-2xl border border-[#f4dfae] bg-[#fffdf7] p-3.5 sm:p-4">
      <div className="flex items-start gap-3">
        <VehicleThumb type={type} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <h3 className="truncate text-[0.9375rem] font-bold text-navy">
              {name}{" "}
              <span className="text-xs font-semibold text-muted">
                {shortId(booking.id)}
              </span>
            </h3>
            <TimeLeft acceptBy={booking.acceptBy} />
          </div>
          <p className="text-[max(0.8125rem,12px)] text-navy">
            {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
          </p>
          <p className="text-[max(0.8125rem,12px)] text-muted">
            {booking.acceptBy
              ? `Accept by ${kolkataLabel(booking.acceptBy)}`
              : "Accept time not set yet"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Money3 label="Trip rent" value={formatPaise(booking.partnerPayablePaise)} />
        <Money3 label="Advance" value={formatPaise(booking.depositPaise)} />
        {booking.bookingFeePaise > 0 ? (
          <Money3 label="Booking fee" value={formatPaise(booking.bookingFeePaise)} />
        ) : null}
        {rejecting ? null : (
          <div className="grid grid-cols-2 gap-2 max-sm:w-full sm:ml-auto">
            <button
              type="button"
              className={`${quietClass} min-h-11`}
              onClick={() => setRejecting(true)}
            >
              Reject
            </button>
            <button
              type="button"
              className={`${buttonClass} min-h-11`}
              disabled={form.pending}
              aria-busy={form.pending}
              onClick={() => void form.run(() => acceptRequest(booking.id))}
            >
              Accept
            </button>
          </div>
        )}
      </div>
      {rejecting ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
            void form.run(() => rejectRequest(booking.id, reason));
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Reason for rejecting
            <input className={inputClass} name="reason" autoFocus />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className={quietClass}
              onClick={() => setRejecting(false)}
            >
              Back
            </button>
            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#be123c] px-5 text-[0.9375rem] font-semibold text-white disabled:opacity-60"
              disabled={form.pending}
              aria-busy={form.pending}
            >
              Reject
            </button>
          </div>
        </form>
      ) : null}
      <FormNote error={form.error} />
    </article>
  );
}

function Money3({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <span className="text-sm font-extrabold text-navy">{value}</span>
    </span>
  );
}

function TimeLeft({ acceptBy }: { acceptBy?: string }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const start = window.setTimeout(() => setNow(Date.now()), 0);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, []);
  if (!acceptBy || now === 0) return null;
  const pill = "shrink-0 rounded-full px-2.5 py-1 text-xs font-bold";
  const left = new Date(acceptBy).getTime() - now;
  if (left <= 0)
    return <p className={`${pill} bg-mist text-muted`}>Accept time has passed</p>;
  const minutes = Math.floor(left / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  return (
    <p className={`${pill} bg-[#fff4dc] text-[#b45309]`}>
      {minutes}m {String(seconds).padStart(2, "0")}s left
    </p>
  );
}

/** Bookings that hold the vehicle: these fill the calendar. */
const HOLDING = ["PAYMENT_PENDING", "REQUESTED", "CONFIRMED", "ON_TRIP", "RETURNED"];
const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const CALENDAR_DAYS = 14;

const weekdayShort = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  timeZone: "Asia/Kolkata",
});
const dayNumber = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  timeZone: "Asia/Kolkata",
});
const dayHeading = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});
const clock = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

/** Midnight in India for the day holding `ms`, as a UTC timestamp. */
function istMidnight(ms: number): number {
  return Math.floor((ms + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
}

function overlaps(from: string, to: string, start: number, end: number): boolean {
  return Date.parse(from) < end && Date.parse(to) > start;
}

function tripSpan(from: string, to: string): string {
  const hours = Math.round((Date.parse(to) - Date.parse(from)) / 3_600_000);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return `${days} ${days === 1 ? "day" : "days"}${rest ? ` ${rest} h` : ""}`;
}

/** Same day: "9:00 am – 6:00 pm". Other day: "9:00 am → Sun 6 Dec, 9:00 am". */
function timeRange(from: string, to: string): string {
  const sameDay = istMidnight(Date.parse(from)) === istMidnight(Date.parse(to));
  return sameDay
    ? `${clock.format(new Date(from))} – ${clock.format(new Date(to))}`
    : `${clock.format(new Date(from))} → ${shortDay.format(new Date(to))}, ${clock.format(new Date(to))}`;
}

function Calendar({ desk, now }: { desk: Desk; now: number }) {
  const [adding, setAdding] = useState(false);
  const today = istMidnight(now);
  const upcoming = desk.bookings
    .filter((b) => HOLDING.includes(b.status) && Date.parse(b.returnAt) > now)
    .sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt));
  const past = desk.bookings
    .filter((b) => !upcoming.includes(b))
    .sort((a, b) => Date.parse(b.pickupAt) - Date.parse(a.pickupAt));
  const blocks = desk.blocks
    .filter((block) => Date.parse(block.to) > now)
    .sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
  // Upcoming bookings, one group per pickup day (a trip already running counts as today).
  const groups = new Map<number, DeskBooking[]>();
  for (const booking of upcoming) {
    const day = Math.max(today, istMidnight(Date.parse(booking.pickupAt)));
    groups.set(day, [...(groups.get(day) ?? []), booking]);
  }

  return (
    <section id="calendar" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-extrabold tracking-tight text-navy">
            Next 2 weeks
          </h2>
          <p className="text-sm text-muted">
            When each vehicle is booked, waiting for you, or blocked.
          </p>
        </div>
        {desk.vehicles.length > 0 ? (
          <button
            type="button"
            className={`${adding ? quietClass : buttonClass} min-h-11 max-sm:w-full`}
            onClick={() => setAdding((open) => !open)}
            aria-expanded={adding}
          >
            {adding ? "Close" : "Block time"}
          </button>
        ) : null}
      </div>

      {adding ? (
        <BlockForm desk={desk} now={now} onDone={() => setAdding(false)} />
      ) : null}

      {desk.vehicles.length === 0 ? (
        <EmptyCard
          icon={<CalendarGlyph big />}
          title="No vehicles yet"
          text="Add a vehicle to see its bookings here."
          action={{ href: "/partner?view=vehicles", label: "Add a vehicle" }}
        />
      ) : (
        <FleetGrid desk={desk} today={today} />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="flex flex-col gap-3">
          <h3 className="text-lg font-extrabold tracking-tight text-navy">Coming up</h3>
          {groups.size === 0 ? (
            <p className="rounded-2xl bg-mist px-4 py-3.5 text-[0.9375rem] text-muted">
              No bookings coming up. New ones show here as soon as customers book.
            </p>
          ) : (
            [...groups].map(([day, bookings]) => (
              <div key={day} className="flex flex-col gap-2">
                <p className="text-xs font-extrabold tracking-wide text-muted uppercase">
                  {day === today
                    ? "Today"
                    : day === today + DAY_MS
                      ? "Tomorrow"
                      : dayHeading.format(new Date(day))}
                </p>
                <ul className="flex flex-col gap-2">
                  {bookings.map((booking) => (
                    <li key={booking.id}>
                      <AgendaRow desk={desk} booking={booking} />
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h3 className="text-lg font-extrabold tracking-tight text-navy">
              Blocked time
            </h3>
            {blocks.length === 0 ? (
              <p className="rounded-2xl bg-mist px-4 py-3.5 text-[0.9375rem] text-muted">
                Nothing blocked. Block time when a vehicle is in service or busy
                elsewhere, so no one can book it.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {blocks.map((block) => (
                  <li key={block.id}>
                    <BlockRow
                      name={vehicleName(desk, block.vehicleId)}
                      from={block.from}
                      to={block.to}
                      onRemove={() => removeBlock(block.vehicleId, block.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {past.length > 0 ? (
            <details className="group rounded-2xl border border-line bg-white">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[0.9375rem] font-bold text-navy">
                Past and cancelled
                <span className="flex items-center gap-2 text-sm font-semibold text-muted">
                  {past.length}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-4 transition-transform group-open:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              </summary>
              <ul className="flex flex-col divide-y divide-line border-t border-line">
                {past.map((booking) => (
                  <li
                    key={booking.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-navy">
                        {vehicleName(desk, booking.vehicleId)}
                      </span>
                      <span className="block text-xs text-muted">
                        {dayRange(booking.pickupAt, booking.returnAt)}
                      </span>
                    </span>
                    <StatusPill status={booking.status} />
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const CELL: Record<
  "booked" | "request" | "blocked",
  { className: string; label: string }
> = {
  booked: { className: "bg-blue", label: "Booked" },
  request: { className: "bg-[#9ec3ff]", label: "Waiting for you" },
  blocked: {
    className: "bg-[repeating-linear-gradient(135deg,#cbd5e1_0_4px,#e2e8f0_4px_8px)]",
    label: "Blocked",
  },
};

type DayState = { kind: keyof typeof CELL; from: string; to: string } | null;

/** What holds a vehicle on the day starting at `start`: a booking first, then a block. */
function dayState(desk: Desk, vehicleId: string, start: number): DayState {
  const end = start + DAY_MS;
  const held = desk.bookings.filter(
    (b) =>
      b.vehicleId === vehicleId &&
      HOLDING.includes(b.status) &&
      overlaps(b.pickupAt, b.returnAt, start, end),
  );
  const booked = held.find((b) => b.status !== "REQUESTED");
  if (booked) return { kind: "booked", from: booked.pickupAt, to: booked.returnAt };
  if (held[0]) return { kind: "request", from: held[0].pickupAt, to: held[0].returnAt };
  const block = desk.blocks.find(
    (b) => b.vehicleId === vehicleId && overlaps(b.from, b.to, start, end),
  );
  return block ? { kind: "blocked", from: block.from, to: block.to } : null;
}

/** The part of `from`–`to` that falls on this day, in words. */
function hoursOnDay(from: string, to: string, start: number): string {
  const starts = Date.parse(from) > start;
  const ends = Date.parse(to) < start + DAY_MS;
  if (starts && ends)
    return `${clock.format(new Date(from))} – ${clock.format(new Date(to))}`;
  if (starts) return `From ${clock.format(new Date(from))}`;
  if (ends) return `Until ${clock.format(new Date(to))}`;
  return "All day";
}

function DayLabel({
  day,
  today,
  tone = "muted",
}: {
  day: number;
  today: boolean;
  tone?: "muted" | "blue";
}) {
  return (
    <span className="flex flex-col items-center leading-tight">
      <span
        className={`text-[10px] font-semibold uppercase ${tone === "blue" ? "text-blue" : "text-muted"}`}
      >
        {weekdayShort.format(new Date(day))}
      </span>
      <span
        className={`text-[0.9375rem] font-extrabold ${tone === "blue" ? "text-blue" : "text-navy"}`}
      >
        {dayNumber.format(new Date(day))}
      </span>
      {/* Today: a small dot under the date. */}
      <span
        className={`mt-0.5 size-1.5 rounded-full ${today ? "bg-blue" : "bg-transparent"}`}
        aria-hidden="true"
      />
      {today ? <span className="sr-only">Today</span> : null}
    </span>
  );
}

const BAR: Record<keyof typeof CELL, string> = {
  booked: "bg-blue text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.7)]",
  request: "bg-[#fff4dc] text-[#b45309] ring-1 ring-[#f4dfae]",
  blocked:
    "bg-[repeating-linear-gradient(135deg,#dfe5ee_0_6px,#eef2f7_6px_12px)] text-[#475569] ring-1 ring-[#d5dde8]",
};

/** Runs of days in a row with the same state, so one booking is one bar. */
function runsFor(desk: Desk, vehicleId: string, days: number[]) {
  const runs: { start: number; length: number; state: NonNullable<DayState> }[] = [];
  days.forEach((day, index) => {
    const state = dayState(desk, vehicleId, day);
    const last = runs.at(-1);
    if (!state) return;
    if (
      last &&
      last.start + last.length === index &&
      last.state.kind === state.kind &&
      last.state.from === state.from
    ) {
      last.length += 1;
    } else {
      runs.push({ start: index, length: 1, state });
    }
  });
  return runs;
}

/** Laptop: a timeline with one row per vehicle and one column per day. */
function Timeline({ desk, days, today }: { desk: Desk; days: number[]; today: number }) {
  const columns = {
    gridTemplateColumns: `var(--name-col) repeat(${days.length}, minmax(2.125rem, 1fr))`,
  };
  const weekend = (day: number) => [0, 6].includes(new Date(day + IST_MS).getUTCDay());
  const shade = (day: number) =>
    day === today ? "bg-[#f1f6ff]" : weekend(day) ? "bg-[#f8fafc]" : "";
  return (
    <div className="hidden flex-col gap-3 sm:flex">
      <div className="overflow-x-auto rounded-2xl border border-line">
        <div className="min-w-[40rem] [--name-col:10.5rem] xl:[--name-col:13.5rem]">
          <div className="grid border-b border-line bg-white" style={columns}>
            <div className="flex items-end px-4 pb-2.5 text-xs font-bold text-muted">
              {desk.vehicles.length} {desk.vehicles.length === 1 ? "vehicle" : "vehicles"}
            </div>
            {days.map((day) => (
              <div
                key={day}
                className={`flex justify-center border-l border-line/60 pt-2.5 pb-1.5 ${shade(day)}`}
              >
                <DayLabel
                  day={day}
                  today={day === today}
                  tone={day === today ? "blue" : "muted"}
                />
              </div>
            ))}
          </div>
          {desk.vehicles.map((vehicle, row) => (
            <div
              key={vehicle.id}
              className={`grid ${row === desk.vehicles.length - 1 ? "" : "border-b border-line"}`}
              style={columns}
            >
              <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 bg-white px-3 py-3">
                <span className="flex h-10 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist">
                  <Image
                    src={ART[vehicle.type] ?? ART.scooter!}
                    alt=""
                    width={80}
                    height={60}
                    className="h-full w-full object-contain p-0.5 mix-blend-multiply"
                  />
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 text-sm leading-tight font-bold text-navy">
                    {vehicle.brand} {vehicle.model}
                  </span>
                  <span className="block truncate text-[11px] font-semibold text-muted">
                    {vehicle.registrationNumber}
                  </span>
                </span>
              </div>
              {days.map((day, index) => (
                <div
                  key={day}
                  className={`row-start-1 border-l border-line/60 ${shade(day)}`}
                  style={{ gridColumnStart: index + 2 }}
                />
              ))}
              {runsFor(desk, vehicle.id, days).map((run) => {
                const label = CELL[run.state.kind].label;
                const until = `${shortDay.format(new Date(run.state.to))}, ${clock.format(new Date(run.state.to))}`;
                return (
                  <div
                    key={`${run.start}-${run.state.from}`}
                    className="row-start-1 flex items-center px-1 py-2.5"
                    style={{ gridColumn: `${run.start + 2} / span ${run.length}` }}
                  >
                    <span
                      title={`${label}: ${shortDay.format(new Date(run.state.from))}, ${clock.format(new Date(run.state.from))} → ${until}`}
                      className={`flex h-9 w-full min-w-0 items-center gap-1.5 rounded-lg px-2 text-[11px] font-bold ${BAR[run.state.kind]}`}
                    >
                      <span className="truncate">
                        {run.length >= 3
                          ? `${label} · until ${until}`
                          : run.length === 2
                            ? label
                            : ""}
                      </span>
                      <span className="sr-only">{run.length === 1 ? label : ""}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-semibold text-muted">
        {(Object.keys(CELL) as (keyof typeof CELL)[]).map((kind) => (
          <li key={kind} className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-5 rounded-[4px] ${BAR[kind]}`} aria-hidden="true" />
            {CELL[kind].label}
          </li>
        ))}
        <li className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-blue" aria-hidden="true" />
          Today
        </li>
      </ul>
    </div>
  );
}

/** Laptop: a timeline. Phone: pick a day, see every vehicle. */
function FleetGrid({ desk, today }: { desk: Desk; today: number }) {
  const days = Array.from(
    { length: CALENDAR_DAYS },
    (_, index) => today + index * DAY_MS,
  );
  return (
    <>
      <PhoneDays desk={desk} days={days} today={today} />
      <Timeline desk={desk} days={days} today={today} />
    </>
  );
}

const DAY_PILL: Record<keyof typeof CELL, string> = {
  booked: "bg-sky text-blue",
  request: "bg-[#fff4dc] text-[#b45309]",
  blocked: "bg-[#eef1f5] text-[#475569]",
};

/** Small marks under a phone day: one per kind of hold that day, coloured like the laptop bars. */
const MARK: Record<keyof typeof CELL, string> = {
  booked: "bg-blue",
  request: "bg-[#f59e0b]",
  blocked:
    "bg-[repeating-linear-gradient(135deg,#94a3b8_0_2px,#e2e8f0_2px_4px)] ring-1 ring-[#cbd5e1]",
};
const KINDS = Object.keys(CELL) as (keyof typeof CELL)[];

function PhoneDays({ desk, days, today }: { desk: Desk; days: number[]; today: number }) {
  const [picked, setPicked] = useState(today);
  const kindsOn = (day: number) => {
    const held = new Set(desk.vehicles.map((v) => dayState(desk, v.id, day)?.kind));
    return KINDS.filter((kind) => held.has(kind));
  };
  return (
    <div className="flex flex-col gap-3 sm:hidden">
      <div
        role="tablist"
        aria-label="Day"
        className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {days.map((day) => {
          const on = day === picked;
          const marks = kindsOn(day);
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPicked(day)}
              className={`flex w-12 shrink-0 flex-col items-center gap-1 rounded-2xl! border py-2 ${
                on ? "border-blue! bg-sky!" : "border-line bg-white"
              }`}
            >
              <DayLabel day={day} today={day === today} tone={on ? "blue" : "muted"} />
              <span className="flex h-2 items-center gap-0.5" aria-hidden="true">
                {marks.map((kind) => (
                  <span key={kind} className={`h-1.5 w-2.5 rounded-full ${MARK[kind]}`} />
                ))}
              </span>
              {marks.length ? (
                <span className="sr-only">
                  {marks.map((kind) => CELL[kind].label).join(", ")}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
        {KINDS.map((kind) => (
          <li key={kind} className="inline-flex items-center gap-1.5">
            <span
              className={`h-1.5 w-2.5 rounded-full ${MARK[kind]}`}
              aria-hidden="true"
            />
            {CELL[kind].label}
          </li>
        ))}
      </ul>
      <p className="text-sm font-bold text-navy">
        {picked === today
          ? "Today"
          : picked === today + DAY_MS
            ? "Tomorrow"
            : dayHeading.format(new Date(picked))}
      </p>
      <ul className="flex flex-col gap-2">
        {desk.vehicles.map((vehicle) => {
          const state = dayState(desk, vehicle.id, picked);
          return (
            <li
              key={vehicle.id}
              className={`relative flex items-center gap-3 overflow-hidden rounded-2xl border p-2.5 pl-3.5 ${
                state?.kind === "blocked"
                  ? "border-[#d5dde8] bg-[#f8fafc]"
                  : "border-line bg-white"
              }`}
            >
              {/* A coloured edge, like the bars on the laptop timeline. */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 w-1.5 ${state ? MARK[state.kind] : "bg-transparent"}`}
              />
              <span className="flex h-11 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist">
                <Image
                  src={ART[vehicle.type] ?? ART.scooter!}
                  alt=""
                  width={80}
                  height={60}
                  className="h-full w-full object-contain p-1 mix-blend-multiply"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-navy">
                  {vehicle.brand} {vehicle.model}
                </span>
                <span className="block truncate text-xs text-muted">
                  {state
                    ? hoursOnDay(state.from, state.to, picked)
                    : vehicle.registrationNumber}
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  state ? DAY_PILL[state.kind] : "bg-ok-soft text-ok"
                }`}
              >
                {state ? CELL[state.kind].label : "Free"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function AgendaRow({ desk, booking }: { desk: Desk; booking: DeskBooking }) {
  const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
  return (
    <article className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_4px_14px_rgba(9,38,91,0.04)]">
      <span className="flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-mist">
        <Image
          src={ART[vehicle?.type ?? "scooter"] ?? ART.scooter!}
          alt=""
          width={96}
          height={72}
          className="h-full w-full object-contain p-1 mix-blend-multiply"
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-[0.9375rem] font-bold text-navy">
            {vehicleName(desk, booking.vehicleId)}
          </p>
          <StatusPill status={booking.status} />
        </div>
        <p className="text-sm text-navy">
          {timeRange(booking.pickupAt, booking.returnAt)}
        </p>
        <p className="text-xs text-muted">
          {tripSpan(booking.pickupAt, booking.returnAt)} · {shortId(booking.id)}
        </p>
      </div>
    </article>
  );
}

function BlockRow({
  name,
  from,
  to,
  onRemove,
}: {
  name: string;
  from: string;
  to: string;
  onRemove: () => Promise<ActionResult>;
}) {
  const form = useForm();
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-3">
      <div className="flex items-center gap-3">
        <span
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[repeating-linear-gradient(135deg,#cbd5e1_0_4px,#e2e8f0_4px_8px)] text-navy"
          aria-hidden="true"
        >
          <Glyph className="size-5">
            <circle cx="12" cy="12" r="8" />
            <path d="m6.5 6.5 11 11" />
          </Glyph>
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.9375rem] font-bold text-navy">{name}</p>
          <p className="text-sm text-muted">
            {shortDay.format(new Date(from))}, {clock.format(new Date(from))} →{" "}
            {shortDay.format(new Date(to))}, {clock.format(new Date(to))}
          </p>
        </div>
        <button
          type="button"
          className="inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-bold text-[#be123c] hover:bg-[#fff1f2] disabled:opacity-60"
          disabled={form.pending}
          aria-busy={form.pending}
          onClick={() => void form.run(onRemove)}
        >
          Remove
        </button>
      </div>
      <FormNote error={form.error} />
    </div>
  );
}

function BlockForm({
  desk,
  now,
  onDone,
}: {
  desk: Desk;
  now: number;
  onDone: () => void;
}) {
  const form = useForm();
  // Start at the next full hour, end a day later.
  const start = Math.ceil(now / 3_600_000) * 3_600_000;
  const minimum = kolkataWall(new Date(now).toISOString());
  return (
    <form
      noValidate
      className="flex flex-col gap-4 rounded-2xl border border-sky-line bg-[#f7faff] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const fromWall = String(data.get("from") ?? "");
        const toWall = String(data.get("to") ?? "");
        const from = kolkataIso(fromWall);
        const to = kolkataIso(toWall);
        if (!from || !to) return form.fail("Choose a start and a later end");
        if (Date.parse(from) < now) {
          return form.fail(
            `Start can't be in the past. Pick ${kolkataLabel(new Date(now).toISOString())} or later.`,
          );
        }
        if (from >= to) return form.fail("End must be after the start");
        void form.run(
          () =>
            saveBlock({
              vehicleId: String(data.get("vehicleId") ?? ""),
              from: fromWall,
              to: toWall,
            }),
          onDone,
        );
      }}
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-base font-extrabold text-navy">Block time</p>
        <p className="text-sm text-muted">
          Customers can&apos;t book the vehicle during this time.
        </p>
      </div>
      <FormNote error={form.error} title="Can't block that time" />
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Vehicle
        <select
          className={inputClass}
          name="vehicleId"
          defaultValue={desk.vehicles[0]?.id}
        >
          {desk.vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {vehicle.brand} {vehicle.model} · {vehicle.registrationNumber}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          From
          <input
            className={inputClass}
            type="datetime-local"
            name="from"
            min={minimum}
            defaultValue={kolkataWall(new Date(start).toISOString())}
            required
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Until
          <input
            className={inputClass}
            type="datetime-local"
            name="to"
            min={minimum}
            defaultValue={kolkataWall(new Date(start + DAY_MS).toISOString())}
            required
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <button type="button" className={quietClass} onClick={onDone}>
          Cancel
        </button>
        <button
          type="submit"
          className={buttonClass}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          {form.pending ? "Blocking…" : "Block this time"}
        </button>
      </div>
    </form>
  );
}

function Vehicles({ desk, cars }: { desk: Desk; cars: boolean }) {
  const [kind, setKind] = useState("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const edited = desk.vehicles.find((vehicle) => vehicle.id === editing);
  const [notice, setNotice] = useState("");
  const top = useRef<HTMLDivElement>(null);
  // The message stays a few seconds, then goes by itself.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const done = (message: string) => {
    setNotice(message);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const kinds = [
    { id: "all", label: "All" },
    ...(cars ? [{ id: "car", label: "Car" }] : []),
    { id: "bike", label: "Bike" },
    { id: "scooter", label: "Scooty" },
  ];
  const shown =
    kind === "all" ? desk.vehicles : desk.vehicles.filter((v) => v.type === kind);
  return (
    <div id="vehicles" ref={top} className="flex scroll-mt-24 flex-col gap-4">
      {notice ? <SuccessNote message={notice} onClose={() => setNotice("")} /> : null}
      {desk.shopStatus !== "approved" ? (
        <ShopApprovalNote status={desk.shopStatus} />
      ) : null}
      {desk.vehicles.length > 0 ? (
        <FilterTabs
          tabs={kinds.map((tab) => ({
            ...tab,
            count:
              tab.id === "all"
                ? desk.vehicles.length
                : desk.vehicles.filter((v) => v.type === tab.id).length,
          }))}
          value={kind}
          onChange={setKind}
        />
      ) : null}
      {shown.length === 0 && desk.vehicles.length > 0 ? (
        <p className="rounded-2xl bg-mist px-4 py-6 text-center text-sm text-muted">
          No vehicles of this type yet.
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {shown.map((vehicle) => {
          return (
            <li
              key={vehicle.id}
              className="rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)]"
            >
              <div className="flex items-center gap-3 p-3 sm:p-4">
                <VehicleThumb type={vehicle.type} size="lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate text-base font-bold text-navy">
                    {vehicle.brand} {vehicle.model}
                  </p>
                  <p className="text-xs font-semibold text-muted">
                    {vehicle.registrationNumber}
                  </p>
                  <p className="text-base font-extrabold text-navy">
                    {formatPaise(vehicle.pricePerDayPaise)}
                    <span className="text-xs font-medium text-muted"> / day</span>
                  </p>
                  <VehicleStatus
                    vehicle={vehicle}
                    shopApproved={desk.shopStatus === "approved"}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(vehicle.id)}
                  aria-label={`Edit ${vehicle.brand} ${vehicle.model}`}
                  className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy hover:bg-mist"
                >
                  Edit
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {desk.pickups.length === 0 ? (
        <ol className="flex flex-col gap-3">
          <li className="flex flex-col gap-3 rounded-2xl border border-sky-line bg-sky/40 p-4 sm:flex-row sm:items-center">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white">
              1
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-bold text-navy">Add a pickup point</span>
              <span className="text-sm leading-6 text-muted">
                Every vehicle belongs to the spot where customers collect it. Add your
                shop first.
              </span>
            </span>
            <Link
              href="/partner?view=pickups"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-blue px-5 text-sm font-semibold text-white"
            >
              Add a pickup point
            </Link>
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-line bg-mist p-4 opacity-70">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-extrabold text-muted ring-1 ring-line">
              2
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-bold text-navy">Add your vehicle</span>
              <span className="text-sm leading-6 text-muted">
                The vehicle form opens here once you have a pickup point.
              </span>
            </span>
          </li>
        </ol>
      ) : (
        <>
          {desk.vehicles.length === 0 ? (
            <p className="rounded-2xl bg-mist px-4 py-6 text-center text-sm text-muted">
              No vehicles yet. Add your first one and customers can book it.
            </p>
          ) : null}
          <button type="button" onClick={() => setAdding(true)} className={buttonClass}>
            <PlusGlyph />
            Add new vehicle
          </button>
        </>
      )}
      {adding ? (
        <Modal title="Add a vehicle" onClose={() => setAdding(false)}>
          <NewVehicle
            pickups={desk.pickups}
            cars={cars}
            onAdded={(name) => {
              // Close the form, so it starts empty next time, and show the list.
              setAdding(false);
              setKind("all");
              done(`${name} is added.`);
            }}
          />
        </Modal>
      ) : null}
      {edited ? (
        <Modal
          title={`Edit ${edited.brand} ${edited.model}`.trim()}
          onClose={() => setEditing(null)}
        >
          <VehicleForm
            vehicle={edited}
            pickups={desk.pickups}
            cars={cars}
            onSaved={(name) => {
              setEditing(null);
              done(`${name} is updated.`);
            }}
          />
        </Modal>
      ) : null}
    </div>
  );
}

/**
 * A modal for a form: a bottom sheet on phones, a centred card on wider screens. It opens
 * when it mounts; Escape, the close button or a press on the dimmed area closes it.
 */
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // The page behind stays put while the modal is open.
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[92dvh] w-full max-w-xl overflow-hidden rounded-t-[26px] bg-white text-navy backdrop:bg-navy/55 backdrop:backdrop-blur-[2px] md:inset-0 md:m-auto md:h-fit md:max-h-[88dvh] md:rounded-[26px] md:shadow-[0_30px_80px_-20px_rgba(9,38,91,0.45)]"
    >
      <div className="flex max-h-[92dvh] flex-col md:max-h-[88dvh]">
        <div className="shrink-0 border-b border-line px-4 pt-2.5 pb-2 sm:px-6 md:pt-4">
          <span
            aria-hidden="true"
            className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-line md:hidden"
          />
          <div className="flex items-center gap-2">
            <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold tracking-tight">
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current?.close()}
              className="-mr-2 inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-mist hover:text-navy"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
          {children}
        </div>
      </div>
    </dialog>
  );
}

/**
 * Dwijo only connects customers to dealers. We check a new shop's papers on
 * WhatsApp and approve the shop once; until then its vehicles stay hidden.
 */
function ShopApprovalNote({ status }: { status: Desk["shopStatus"] }) {
  const [title, text] =
    status === "rejected" || status === "suspended"
      ? [
          "Your shop is not live",
          "Customers can't see your vehicles. Message us on WhatsApp and we'll help you sort it out.",
        ]
      : [
          "We're checking your shop",
          "We'll message you on WhatsApp for your shop papers. Once we approve your shop, all your vehicles show to customers. You can add vehicles now.",
        ];
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3"
    >
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f59e0b] text-xs font-bold text-white">
        !
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-bold text-navy">{title}</span>
        <span className="text-sm leading-6 text-[#7a4a05]">{text}</span>
      </span>
    </div>
  );
}

function VehicleStatus({
  vehicle,
  shopApproved,
}: {
  vehicle: DeskVehicle;
  shopApproved: boolean;
}) {
  // A vehicle that is live needs no badge; only flag the ones customers can't see.
  const [label, tone] = !vehicle.listed
    ? ["Hidden", "bg-mist text-muted"]
    : vehicle.status === "rejected" || vehicle.status === "inactive"
      ? ["Not shown", "bg-[#fff1f2] text-[#be123c]"]
      : shopApproved
        ? [null, ""]
        : ["Waiting for shop approval", "bg-[#fff4dc] text-[#b45309]"];
  if (!label) return null;
  return (
    <span className={`w-fit rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
      {label}
    </span>
  );
}

function VehicleForm({
  vehicle,
  pickups,
  cars,
  onSaved,
}: {
  vehicle: DeskVehicle;
  pickups: DeskPoint[];
  cars: boolean;
  onSaved: (name: string) => void;
}) {
  const form = useForm();
  const [stage, setStage] = useState("");
  const [saved, setSaved] = useState(vehicle.photos);
  const [files, setFiles] = useState<File[]>([]);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (saved.length + files.length === 0) {
          form.fail("Keep at least one photo");
          return;
        }
        const fields = fieldsFrom(data, vehicle);
        void form.run(
          async () => {
            const added = await publishPhotos(files, setStage);
            setStage("Saving changes…");
            return saveVehicle({
              id: vehicle.id,
              photos: [...saved, ...added],
              ...fields,
            });
          },
          () => onSaved(`${fields.brand} ${fields.model}`.trim() || "The vehicle"),
        );
      }}
    >
      <fieldset
        disabled={form.pending}
        className="flex min-w-0 flex-col gap-4 disabled:opacity-70"
      >
        <PhotoPicker files={files} onFiles={setFiles} saved={saved} onSaved={setSaved} />
        <VehicleFields data={vehicle} pickups={pickups} cars={cars} />
      </fieldset>
      <button
        type="submit"
        className={buttonClass}
        disabled={form.pending}
        aria-busy={form.pending}
      >
        {form.pending ? stage || "Saving changes…" : "Save changes"}
      </button>
      <FormNote error={form.error} title="Your changes were not saved" />
    </form>
  );
}

const MAX_PHOTOS = 4;

/** Up to 4 photos: new files with previews, plus any already saved on the vehicle. */
function PhotoPicker({
  files,
  onFiles,
  saved = [],
  onSaved,
}: {
  files: File[];
  onFiles: (files: File[]) => void;
  saved?: string[];
  onSaved?: (keys: string[]) => void;
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    // Previews follow the chosen files; the old URLs are freed below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  const total = saved.length + files.length;
  const room = MAX_PHOTOS - total;

  const tile = "relative size-16 shrink-0 overflow-hidden rounded-xl";
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
        Photos{" "}
        <span className="font-semibold normal-case tracking-normal">
          · {total}/{MAX_PHOTOS}
        </span>
      </p>
      <ul className="flex flex-wrap gap-2">
        {saved.map((key, index) => (
          <li
            key={key}
            className={`${tile} flex items-center justify-center border border-line bg-mist`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6 text-blue"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3.5" y="5" width="17" height="14" rx="2" />
              <path d="m4 17 5-5 4 4 2-2 5 4" />
            </svg>
            <span className="sr-only">Saved photo {index + 1}</span>
            {index === 0 ? <CoverTag /> : null}
            {onSaved && total > 1 ? (
              <RemoveButton
                label={`Remove saved photo ${index + 1}`}
                onClick={() => onSaved(saved.filter((other) => other !== key))}
              />
            ) : null}
          </li>
        ))}
        {files.map((file, index) => (
          <li
            key={`${file.name}-${file.size}-${index}`}
            className={`${tile} border border-line bg-mist`}
          >
            {previews[index] ? (
              // A local preview of the chosen file; next/image cannot load blob URLs.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[index]} alt="" className="h-full w-full object-cover" />
            ) : null}
            {saved.length === 0 && index === 0 ? <CoverTag /> : null}
            <RemoveButton
              label={`Remove ${file.name}`}
              onClick={() => onFiles(files.filter((_, at) => at !== index))}
            />
          </li>
        ))}
        {room > 0 ? (
          <li>
            <label
              className={`${tile} flex cursor-pointer flex-col items-center justify-center gap-0.5 border-2 border-dashed border-sky-line bg-sky/40 text-blue hover:border-blue`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span className="text-[11px] font-bold">Add</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                className="sr-only"
                onChange={(event) => {
                  const picked = Array.from(event.target.files ?? []).slice(0, room);
                  onFiles([...files, ...picked]);
                  event.target.value = "";
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function CoverTag() {
  return (
    <span className="absolute inset-x-0 bottom-0 bg-navy/75 py-0.5 text-center text-[9px] font-bold tracking-wide text-white uppercase">
      Cover
    </span>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-white/95 text-navy shadow-[0_2px_6px_rgba(9,38,91,0.3)] hover:text-[#be123c]"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-3"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/** Uploads each photo in turn and returns the stored keys. */
async function publishPhotos(
  files: File[],
  onStage: (stage: string) => void = () => {},
): Promise<string[]> {
  const keys: string[] = [];
  for (const [index, file] of files.entries()) {
    onStage(
      files.length > 1
        ? `Uploading photo ${index + 1} of ${files.length}…`
        : "Uploading photo…",
    );
    keys.push(await publishPhoto(file));
  }
  return keys;
}

function NewVehicle({
  pickups,
  cars,
  onAdded,
}: {
  pickups: DeskPoint[];
  cars: boolean;
  /** Called with the vehicle's name once it is saved. */
  onAdded: (name: string) => void;
}) {
  const form = useForm();
  const [stage, setStage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const blank: DeskVehicle = {
    id: "",
    pickupPointId: pickups[0]?.id ?? "",
    type: "scooter",
    brand: "",
    model: "",
    registrationNumber: "",
    photos: [],
    pricePerHourPaise: 0,
    pricePerDayPaise: 0,
    pricePerWeekPaise: 0,
    pricePerHalfDayPaise: 0,
    depositPaise: 0,
    includedKmPerDay: 0,
    extraKmRatePaise: 0,
    lateFeePerHourPaise: 0,
    fuelRule: "full_to_full",
    status: "pending_review",
    listed: false,
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (files.length === 0) {
          form.fail("Add at least one photo");
          return;
        }
        const fields = fieldsFrom(data, blank);
        const element = event.currentTarget;
        void form.run(
          async () => {
            const keys = await publishPhotos(files, setStage);
            setStage("Adding the vehicle…");
            return createVehicle({ id: "", photos: keys, ...fields });
          },
          () => {
            element.reset();
            setFiles([]);
            onAdded(`${fields.brand} ${fields.model}`.trim() || "The vehicle");
          },
        );
      }}
    >
      <fieldset
        disabled={form.pending}
        className="flex min-w-0 flex-col gap-3 disabled:opacity-70"
      >
        <PhotoPicker files={files} onFiles={setFiles} />
        <VehicleFields data={blank} pickups={pickups} cars={cars} />
      </fieldset>
      <button
        type="submit"
        className={buttonClass}
        disabled={form.pending}
        aria-busy={form.pending}
      >
        {form.pending ? stage || "Adding the vehicle…" : "Add vehicle"}
      </button>
      <FormNote error={form.error} title="The vehicle was not added" />
    </form>
  );
}

/** A suggested advance per type, part of the rent. The dealer can change it. */
const DEPOSITS: Record<string, number> = { scooter: 1000, bike: 2000, car: 5000 };

/** A late hour costs this much unless the shop sets its own. */
const LATE_FEE_RUPEES = "100";

const money = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Brand, then model, from the Indian lists for the chosen type. "Other" opens a text box
 * for anything missing. A saved vehicle whose brand or model is not listed opens on "Other"
 * with its text, so editing never loses it.
 */
function BrandModel({
  kind,
  brand,
  model,
}: {
  kind: string;
  brand: string;
  model: string;
}) {
  const brands = brandsFor(kind);
  const knownBrand = brands.includes(brand);
  const [brandChoice, setBrandChoice] = useState(knownBrand ? brand : brand ? OTHER : "");
  const [brandText, setBrandText] = useState(knownBrand ? "" : brand);
  const models = brandChoice && brandChoice !== OTHER ? modelsFor(kind, brandChoice) : [];
  const knownModel = models.includes(model);
  const [modelChoice, setModelChoice] = useState(
    knownModel ? model : model && brandChoice ? OTHER : "",
  );
  const [modelText, setModelText] = useState(knownModel ? "" : model);
  const otherBrand = brandChoice === OTHER;
  // With a typed brand there is no list, so the model is typed too.
  const otherModel = otherBrand || modelChoice === OTHER;
  const kindName = kind === "car" ? "car" : kind === "bike" ? "bike" : "scooty";
  return (
    <>
      <div className="flex min-w-0 flex-col gap-2">
        <select
          name={otherBrand ? undefined : "brand"}
          value={brandChoice}
          onChange={(event) => {
            setBrandChoice(event.target.value);
            setModelChoice("");
            setModelText("");
          }}
          aria-label="Brand"
          className="w-full min-w-0"
          required
        >
          <option value="" disabled>
            Brand
          </option>
          {brands.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={OTHER}>Other brand…</option>
        </select>
        {otherBrand ? (
          <input
            name="brand"
            value={brandText}
            onChange={(event) => setBrandText(event.target.value)}
            placeholder="Type the brand"
            aria-label="Brand name"
            className="w-full min-w-0"
            required
            autoFocus
          />
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {otherBrand ? null : (
          <select
            name={modelChoice === OTHER ? undefined : "model"}
            value={modelChoice}
            onChange={(event) => setModelChoice(event.target.value)}
            aria-label="Model"
            className="w-full min-w-0 disabled:opacity-60"
            disabled={!brandChoice}
            required
          >
            <option value="" disabled>
              {brandChoice ? "Model" : "Pick a brand first"}
            </option>
            {models.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            <option value={OTHER}>Other model…</option>
          </select>
        )}
        {otherModel ? (
          <input
            name="model"
            value={modelText}
            onChange={(event) => setModelText(event.target.value)}
            placeholder={`Type the ${kindName} model`}
            aria-label="Model name"
            className="w-full min-w-0"
            required
          />
        ) : null}
      </div>
    </>
  );
}

function VehicleFields({
  data,
  pickups,
  cars,
}: {
  data: DeskVehicle;
  pickups: DeskPoint[];
  cars: boolean;
}) {
  const isNew = data.id === "";
  const [type, setType] = useState(data.type || "scooter");
  const [day, setDay] = useState(isNew ? "" : rupeeInput(data.pricePerDayPaise));
  // Empty until the dealer types one: then it follows the day price as half of it.
  const [halfDay, setHalfDay] = useState(
    isNew || data.pricePerHalfDayPaise === Math.round(data.pricePerDayPaise / 2)
      ? ""
      : rupeeInput(data.pricePerHalfDayPaise),
  );
  const halfSuggested = Number(day) > 0 ? money(Number(day) / 2) : "";
  const [deposit, setDeposit] = useState(
    isNew ? String(DEPOSITS[data.type] ?? 1000) : rupeeInput(data.depositPaise),
  );
  const [depositTouched, setDepositTouched] = useState(!isNew);
  const [lateFee, setLateFee] = useState(
    isNew ? LATE_FEE_RUPEES : rupeeInput(data.lateFeePerHourPaise),
  );
  const [fuel, setFuel] = useState(data.fuelRule || "full_to_full");

  const types = [
    { id: "scooter", label: "Scooty" },
    { id: "bike", label: "Bike" },
    ...(cars ? [{ id: "car", label: "Car" }] : []),
  ];

  const chips = [
    "Charged per day and half day",
    `₹${lateFee || "0"}/late hr`,
    fuel === "same_level" ? "Same fuel back" : "Full tank back",
  ];

  const priceBox = "min-h-13! w-full min-w-0 pt-4! pl-6! text-[0.9375rem] font-semibold";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
          Type
        </p>
        <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-xl bg-mist p-1">
          {types.map((option) => (
            <label
              key={option.id}
              className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-muted has-checked:bg-white has-checked:text-blue has-checked:shadow-[0_1px_4px_rgba(9,38,91,0.12)]"
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value={option.id}
                checked={type === option.id}
                onChange={() => {
                  setType(option.id);
                  if (!depositTouched) setDeposit(String(DEPOSITS[option.id] ?? 1000));
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
          Details
        </p>
        <div className="grid grid-cols-2 gap-2">
          <BrandModel key={type} kind={type} brand={data.brand} model={data.model} />
          <input
            name="registrationNumber"
            defaultValue={data.registrationNumber}
            placeholder="Registration · AS16 AB 1234"
            aria-label="Registration number"
            className="col-span-2 w-full uppercase placeholder:normal-case"
            required
          />
          {pickups.length > 1 ? (
            <select
              name="pickupPointId"
              defaultValue={data.pickupPointId}
              aria-label="Pickup point"
              className="col-span-2"
            >
              {pickups.map((point) => (
                <option key={point.id} value={point.id}>
                  Pickup: {point.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="col-span-2 flex items-center gap-1.5 text-xs text-muted">
              <PinGlyph className="size-3.5" />
              Pickup at{" "}
              <span className="font-semibold text-navy">{pickups[0]?.name ?? "—"}</span>
              <input type="hidden" name="pickupPointId" value={pickups[0]?.id ?? ""} />
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
          Rent and advance
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <PriceBox label="Per day">
            <input
              name="day"
              inputMode="decimal"
              value={day}
              onChange={(event) => setDay(event.target.value)}
              placeholder="500"
              aria-label="Rent per day in rupees"
              className={priceBox}
              required
            />
          </PriceBox>
          <PriceBox label="Half day · 12 h">
            <input
              name="halfDay"
              inputMode="decimal"
              value={halfDay}
              onChange={(event) => setHalfDay(event.target.value)}
              placeholder={halfSuggested || "250"}
              aria-label="Rent for a half day of 12 hours, in rupees"
              className={priceBox}
            />
            {halfDay ? null : (
              <input type="hidden" name="halfDay" value={halfSuggested} />
            )}
          </PriceBox>
          <PriceBox label="Advance">
            <input
              name="deposit"
              inputMode="decimal"
              value={deposit}
              onChange={(event) => {
                setDepositTouched(true);
                setDeposit(event.target.value);
              }}
              aria-label="Advance in rupees, part of the rent and not refundable"
              className={priceBox}
            />
          </PriceBox>
        </div>
        <p className="text-xs text-muted">
          A trip is charged by whole days and half days. Over 12 hours counts as a full
          day. The advance holds the vehicle: it is part of the rent and is not refunded.
        </p>
        <details className="group mt-1">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-[max(0.8125rem,12px)] font-semibold text-navy"
              >
                {chip}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-line bg-sky px-3 py-1.5 text-[max(0.8125rem,12px)] font-bold text-blue">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" />
              </svg>
              <span className="group-open:hidden">Edit rates</span>
              <span className="hidden group-open:inline">Done</span>
            </span>
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
              Late return, per hour ₹
              <input
                className="w-full min-w-0"
                name="lateFee"
                inputMode="decimal"
                value={lateFee}
                onChange={(event) => setLateFee(event.target.value)}
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
              Fuel
              <select
                name="fuelRule"
                value={fuel}
                onChange={(event) => setFuel(event.target.value)}
              >
                <option value="full_to_full">Full tank</option>
                <option value="same_level">Same level</option>
              </select>
            </label>
          </div>
        </details>
      </div>
    </div>
  );
}

function PriceBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="relative block min-w-0">
      <span className="pointer-events-none absolute top-1 left-3 text-[10px] font-semibold text-muted">
        {label}
      </span>
      <span className="pointer-events-none absolute bottom-2.5 left-3 text-[0.9375rem] font-semibold text-navy">
        ₹
      </span>
      {children}
    </label>
  );
}

function Pickups({ desk }: { desk: Desk }) {
  const count = desk.pickups.length;
  return (
    <div id="pickups" className="flex flex-col gap-4">
      {count > 0 ? (
        <>
          <p className="text-sm font-bold text-muted">Saved ({count})</p>
          <ul className="flex flex-col gap-3">
            {desk.pickups.map((point) => (
              <li key={point.id}>
                <details className="group rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-[20px] p-4 hover:bg-mist/60 sm:gap-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
                      <PinGlyph className="size-5" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-base font-bold text-navy">
                        {point.name || "Unnamed point"}
                      </span>
                      <span className="truncate text-sm text-muted">{point.address}</span>
                      <span className="text-xs font-semibold text-navy/70">
                        {hoursSummary(point)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy group-open:bg-mist">
                      <span className="group-open:hidden">Edit</span>
                      <span className="hidden group-open:inline">Close</span>
                    </span>
                  </summary>
                  <div className="border-t border-line p-4 sm:p-5">
                    <PickupForm point={point} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <details className="group rounded-[20px] border border-dashed border-sky-line bg-white/60 open:border-solid open:border-line open:bg-white open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-[20px] px-4 py-3 text-blue [&::-webkit-details-marker]:hidden">
              <span className="flex size-9 items-center justify-center rounded-xl bg-blue text-white">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="text-base font-bold">Add another pickup point</span>
            </summary>
            <div className="border-t border-line p-4 sm:p-5">
              <PickupForm />
            </div>
          </details>
        </>
      ) : (
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
              <PinGlyph className="size-5" />
            </span>
            <div className="flex flex-col">
              <h2 className="text-lg font-extrabold text-navy">
                Add your first pickup point
              </h2>
              <p className="text-sm text-muted">Needed before you can list a vehicle.</p>
            </div>
          </div>
          <PickupForm />
        </div>
      )}
    </div>
  );
}

function hoursSummary(point: DeskPoint): string {
  const open = point.openingHours.find(
    (hour) => !hour.closed && hour.opens && hour.closes,
  );
  const closed = point.openingHours
    .filter((hour) => hour.closed)
    .map((hour) => days[hour.day])
    .filter(Boolean);
  const hours = open ? `${open.opens}–${open.closes}` : "Hours not set";
  return closed.length
    ? `${hours} · Closed ${closed.join(", ")}`
    : `${hours} · Open every day`;
}

function PinGlyph({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

const fieldLabel = "flex flex-col gap-1.5 text-sm font-semibold text-navy";

function PickupForm({ point }: { point?: DeskPoint }) {
  const form = useForm();
  const open = point?.openingHours.find(
    (hour) => !hour.closed && hour.opens && hour.closes,
  );
  const [longitude, setLongitude] = useState(point?.longitude ?? 91.7362);
  const [latitude, setLatitude] = useState(point?.latitude ?? 26.1445);
  const [placed, setPlaced] = useState(Boolean(point));
  const address = useRef<HTMLInputElement>(null);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!placed) {
          form.fail("Drop a pin on the map");
          return;
        }
        const data = new FormData(event.currentTarget);
        const closedDays = data
          .getAll("closed")
          .map((day) => Number(day))
          .filter((day) => Number.isInteger(day));
        void form.run(() =>
          savePickup({
            ...(point ? { id: point.id } : {}),
            name: String(data.get("name") ?? ""),
            address: String(data.get("address") ?? ""),
            longitude,
            latitude,
            opens: String(data.get("opens") ?? ""),
            closes: String(data.get("closes") ?? ""),
            closedDays,
            rules: String(data.get("rules") ?? "")
              .split("\n")
              .map((line) => line.trim())
              .filter((line) => line.length > 0),
          }),
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>
          Name
          <input
            name="name"
            defaultValue={point?.name ?? ""}
            placeholder="Main shop"
            required
          />
        </label>
        <label className={fieldLabel}>
          Address
          <input
            ref={address}
            name="address"
            defaultValue={point?.address ?? ""}
            placeholder="Filled in when you search or pick on the map"
            onInput={(event) => {
              event.currentTarget.dataset.typed = event.currentTarget.value ? "1" : "";
            }}
            required
          />
        </label>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-2xl bg-mist p-4">
        <legend className="sr-only">Opening hours</legend>
        <p aria-hidden="true" className="text-sm font-semibold text-navy">
          Opening hours
        </p>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
            Opens
            <input
              type="time"
              name="opens"
              defaultValue={open?.opens ?? "09:00"}
              required
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
            Closes
            <input
              type="time"
              name="closes"
              defaultValue={open?.closes ?? "18:00"}
              required
            />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted">Closed on (tap to mark)</p>
          <div className="flex flex-wrap gap-2">
            {days.map((label, day) => (
              <label
                key={label}
                className="inline-flex min-h-10 min-w-14 cursor-pointer items-center justify-center rounded-full border border-line bg-white px-3 text-sm font-semibold text-navy hover:border-sky-line has-checked:border-[#fda4af] has-checked:bg-[#fff1f2] has-checked:text-[#be123c] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
              >
                <input
                  className="sr-only"
                  type="checkbox"
                  name="closed"
                  value={day}
                  defaultChecked={point?.openingHours.some(
                    (hour) => hour.day === day && hour.closed,
                  )}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <label className={fieldLabel}>
        Ride rules (terms and conditions)
        <span className="text-xs font-normal text-muted">
          One rule per line, up to 12. Riders see these on every vehicle from this shop
          before they book.
        </span>
        <textarea
          name="rules"
          rows={5}
          defaultValue={(point?.rules ?? []).join("\n")}
          placeholder={
            "Bring your driving licence and a photo ID\nWear a helmet at all times\nAsk before riding outside the city"
          }
          className="min-h-32 resize-y"
        />
      </label>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-navy">Location</p>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              placed ? "bg-[#e6f8ec] text-[#15803d]" : "bg-[#fff4dc] text-[#b45309]"
            }`}
          >
            <PinGlyph className="size-3.5" />
            {placed
              ? `Pin set · ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
              : "No pin yet"}
          </span>
        </div>
        <LocationPicker
          longitude={point?.longitude ?? 91.7362}
          latitude={point?.latitude ?? 26.1445}
          onPick={(lng, lat) => {
            setLongitude(lng);
            setLatitude(lat);
            setPlaced(true);
          }}
          onAddress={(text) => {
            const field = address.current;
            if (field && !field.dataset.typed) field.value = text;
          }}
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-end">
        <FormNote error={form.error} />
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-6 text-[0.9375rem] font-semibold text-white hover:bg-ink disabled:opacity-60"
          disabled={form.pending}
          aria-busy={form.pending}
        >
          {form.pending ? "Saving…" : point ? "Save changes" : "Add pickup point"}
        </button>
      </div>
    </form>
  );
}

function Documents({ desk, rentalConsent }: { desk: Desk; rentalConsent: string }) {
  return (
    <section id="documents" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Documents</h2>
      {desk.documents.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No documents uploaded yet.</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {desk.documents.map((document) => (
          <li key={document.id} className="text-[0.9375rem] leading-7 text-navy">
            {paperLabel(document.type)} ·{" "}
            {ownerName(desk, document.ownerType, document.ownerId)} ·{" "}
            {document.reviewStatus} · {expiryText(document.expiresAt, document.warning)}
          </li>
        ))}
      </ul>
      <DocumentForm desk={desk} rentalConsent={rentalConsent} />
    </section>
  );
}

function DocumentForm({ desk, rentalConsent }: { desk: Desk; rentalConsent: string }) {
  const form = useForm();
  // The "Upload" links on the Vehicles page say which paper, and for which vehicle.
  const query = useSearchParams();
  const askedPaper = query.get("paper");
  const askedVehicle = query.get("vehicle");
  const [type, setType] = useState(() =>
    papers.some((item) => item.value === askedPaper)
      ? String(askedPaper)
      : "rental_licence",
  );
  const [vehicleId, setVehicleId] = useState(() =>
    desk.vehicles.some((item) => item.id === askedVehicle)
      ? String(askedVehicle)
      : (desk.vehicles[0]?.id ?? ""),
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (askedPaper)
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [askedPaper]);
  return (
    <form
      ref={formRef}
      className="flex scroll-mt-24 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const file = data.get("file");
        const expiresAt = kolkataIso(`${String(data.get("expires") ?? "")}T00:00`);
        const chosen = String(data.get("type") ?? "");
        const vehicleId = String(data.get("vehicleId") ?? "");
        if (!(file instanceof File) || file.size === 0) {
          form.fail("Add the file");
          return;
        }
        if (!expiresAt) {
          form.fail("Add the expiry date");
          return;
        }
        if (chosen === "rental_licence" && data.get("consent") !== "yes") {
          form.fail("The document needs your consent to be stored");
          return;
        }
        void form.run(async () => {
          const fileKey = await putPrivate(file);
          return saveDocument({
            type: chosen,
            fileKey,
            contentType: file.type,
            expiresAt,
            ...(chosen === "rental_licence" ? {} : { vehicleId }),
          });
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Document
        <select
          className={inputClass}
          name="type"
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          {papers.map((paper) => (
            <option key={paper.value} value={paper.value}>
              {paper.label}
            </option>
          ))}
        </select>
      </label>
      {desk.vehicles.length > 0 ? (
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Vehicle, for a vehicle paper
          <select
            className={inputClass}
            name="vehicleId"
            value={vehicleId}
            onChange={(event) => setVehicleId(event.target.value)}
          >
            {desk.vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.brand} {vehicle.model}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Expiry date
        <input className={inputClass} type="date" name="expires" required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        File, JPEG, PNG, or PDF
        <input
          className={inputClass}
          type="file"
          name="file"
          accept="image/jpeg,image/png,application/pdf"
        />
      </label>
      {type === "rental_licence" ? (
        <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] font-medium text-navy">
          <input type="checkbox" name="consent" value="yes" />
          {rentalConsent}
        </label>
      ) : null}
      <button
        type="submit"
        className={buttonClass}
        disabled={form.pending}
        aria-busy={form.pending}
      >
        Upload document
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Handovers({ desk }: { desk: Desk }) {
  const rows = desk.bookings
    .filter((booking) => booking.status === "CONFIRMED")
    .sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt));
  if (rows.length === 0) {
    return (
      <EmptyCard
        icon={<DeskIcon name="key" className="size-7" />}
        title="Nothing to hand over"
        text="Confirmed bookings show here when it's time to give the vehicle to the customer."
      />
    );
  }
  return (
    <section id="handover" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">
          Hand over a vehicle
        </h2>
        <p className="text-sm text-muted">
          Check the customer and enter their pickup code.
        </p>
      </div>
      {rows.map((booking) => {
        const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
        return (
          <HandoverForm
            key={booking.id}
            booking={booking}
            name={vehicleName(desk, booking.vehicleId)}
            type={vehicle?.type ?? "scooter"}
            plate={vehicle?.registrationNumber ?? ""}
          />
        );
      })}
    </section>
  );
}

function StepTitle({
  number,
  title,
  hint,
  done,
}: {
  number: number;
  title: string;
  hint?: string;
  done: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
          done ? "bg-ok text-white" : "bg-sky text-blue"
        }`}
        aria-hidden="true"
      >
        {done ? (
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        ) : (
          number
        )}
      </span>
      <div className="flex min-w-0 flex-col">
        <p className="text-[0.9375rem] font-bold text-navy">{title}</p>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

/** Top of a handover or return card: the vehicle, its trip times and the money. */
function TripHeader({
  booking,
  name,
  type,
  plate,
  note,
  money,
}: {
  booking: DeskBooking;
  name: string;
  type: string;
  plate: string;
  note?: ReactNode;
  money: { label: string; value: string; strong?: boolean }[];
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-line bg-linear-to-br from-[#f5f9ff] to-white p-4 sm:flex-row sm:items-center sm:p-5">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <VehicleThumb type={type} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg font-extrabold text-navy">{name}</h3>
            <StatusPill status={booking.status} />
          </div>
          <p className="text-xs font-semibold text-muted">
            {plate ? `${plate} · ` : ""}
            {shortId(booking.id)}
          </p>
          <p className="flex items-center gap-1.5 text-sm text-navy">
            <CalendarGlyph />
            Pickup {shortDay.format(new Date(booking.pickupAt))},{" "}
            {clock.format(new Date(booking.pickupAt))} · Return{" "}
            {shortDay.format(new Date(booking.returnAt))},{" "}
            {clock.format(new Date(booking.returnAt))}
          </p>
          {note}
        </div>
      </div>
      <dl
        className={`grid gap-2 sm:shrink-0 ${money.length === 3 ? "grid-cols-3 sm:w-[21rem]" : "grid-cols-2 sm:w-[14rem]"}`}
      >
        {money.map((item) => (
          <div
            key={item.label}
            className={`rounded-xl px-3 py-2 ${item.strong ? "bg-blue text-white" : "bg-white ring-1 ring-line"}`}
          >
            <dt
              className={`text-[11px] font-semibold ${item.strong ? "text-white/80" : "text-muted"}`}
            >
              {item.label}
            </dt>
            <dd className={`text-sm font-extrabold ${item.strong ? "" : "text-navy"}`}>
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

/** Chosen photos as small previews, with a camera tile to add more. */
function PhotoTiles({
  files,
  onFiles,
  max,
  label = "Add photo",
}: {
  files: File[];
  onFiles: (files: File[]) => void;
  max: number;
  label?: string;
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    // Previews follow the chosen files; the old URLs are freed below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  const room = max - files.length;
  return (
    <ul className="flex flex-wrap gap-2 sm:ml-10">
      {files.map((file, index) => (
        <li
          key={`${file.name}-${file.size}-${index}`}
          className="relative size-20 overflow-hidden rounded-xl border border-line bg-mist"
        >
          {previews[index] ? (
            // A local preview of the chosen file; next/image cannot load blob URLs.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previews[index]} alt="" className="h-full w-full object-cover" />
          ) : null}
          <RemoveButton
            label={`Remove photo ${index + 1}`}
            onClick={() => onFiles(files.filter((_, at) => at !== index))}
          />
        </li>
      ))}
      {room > 0 ? (
        <li>
          <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-sky-line bg-sky/40 text-center text-blue hover:border-blue">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z" />
              <circle cx="12" cy="13" r="3.2" />
            </svg>
            <span className="px-1 text-[11px] leading-tight font-bold">{label}</span>
            <input
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              multiple={max > 1}
              className="sr-only"
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []).slice(0, room);
                onFiles([...files, ...picked]);
                event.target.value = "";
              }}
            />
          </label>
        </li>
      ) : null}
    </ul>
  );
}

function HandoverForm({
  booking,
  name,
  type,
  plate,
}: {
  booking: DeskBooking;
  name: string;
  type: string;
  plate: string;
}) {
  const form = useForm();
  const [checked, setChecked] = useState(false);
  const [code, setCode] = useState("");
  // The advance is part of the rent and already with the shop: collect the rest now.
  const total = pickupBalancePaise(booking.partnerPayablePaise, booking.depositPaise);
  const codeDone = /^\d{6}$/.test(code);
  return (
    <form
      className="overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)]"
      onSubmit={(event) => {
        event.preventDefault();
        if (!checked)
          return form.fail(
            "Tick that you checked the customer's original driving licence",
          );
        if (!codeDone)
          return form.fail("Enter the 6-digit pickup code from the customer");
        void form.run(async () => {
          return handOver({
            bookingId: booking.id,
            balancePaise: total,
            depositPaise: booking.depositPaise,
            otp: code,
          });
        });
      }}
    >
      <TripHeader
        booking={booking}
        name={name}
        type={type}
        plate={plate}
        money={[
          { label: "Advance paid", value: formatPaise(booking.depositPaise) },
          { label: "Collect now", value: formatPaise(total), strong: true },
        ]}
      />

      <fieldset
        disabled={form.pending}
        className="flex min-w-0 flex-col divide-y divide-line"
      >
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <StepTitle
            number={1}
            title="Check the customer"
            hint="Match the original driving licence with the person."
            done={checked}
          />
          <label
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-[0.9375rem] font-semibold sm:ml-10 ${
              checked
                ? "border-ok bg-ok-soft text-ok"
                : "border-line bg-white text-navy hover:border-sky-line"
            }`}
          >
            <input
              type="checkbox"
              className="size-5 accent-[#16a34a]"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            I saw the original driving licence
          </label>
        </div>

        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <StepTitle
            number={2}
            title="Pickup code"
            hint="The customer sees a 6-digit code on their booking. Ask them for it."
            done={codeDone}
          />
          <input
            className={`${inputClass} max-w-[15rem] text-center text-2xl! font-extrabold tracking-[0.4em] sm:ml-10`}
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••••"
            aria-label="Pickup code from the customer"
            value={code}
            onChange={(event) =>
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
          />
        </div>
      </fieldset>

      <footer className="flex flex-col gap-3 border-t border-line bg-[#fafcff] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="text-sm text-muted">
          Collect <span className="font-bold text-navy">{formatPaise(total)}</span> before
          you hand over the keys.
        </p>
        <button
          type="submit"
          className={`${buttonClass} max-sm:w-full sm:min-w-52`}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          {form.pending ? "Handing over…" : "Hand over the vehicle"}
        </button>
      </footer>
      {form.error ? (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <FormNote error={form.error} />
        </div>
      ) : null}
    </form>
  );
}

function Returns({ desk, now }: { desk: Desk; now: number }) {
  const rows = desk.bookings
    .filter((booking) => booking.status === "ON_TRIP")
    .sort((a, b) => Date.parse(a.returnAt) - Date.parse(b.returnAt));
  if (rows.length === 0) {
    return (
      <EmptyCard
        icon={<DeskIcon name="return" className="size-7" />}
        title="Nothing to take back"
        text="Vehicles out on a trip show here when the customer brings them back."
      />
    );
  }
  return (
    <section id="returns" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">
          Take a vehicle back
        </h2>
        <p className="text-sm text-muted">
          Add any damage. The customer then accepts or questions the bill.
        </p>
      </div>
      {rows.map((booking) => {
        const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
        return (
          <ReturnForm
            key={booking.id}
            booking={booking}
            name={vehicleName(desk, booking.vehicleId)}
            type={vehicle?.type ?? "scooter"}
            plate={vehicle?.registrationNumber ?? ""}
            now={now}
          />
        );
      })}
    </section>
  );
}

function ReturnForm({
  booking,
  name,
  type,
  plate,
  now,
}: {
  booking: DeskBooking;
  name: string;
  type: string;
  plate: string;
  now: number;
}) {
  const form = useForm();
  const [damaged, setDamaged] = useState<boolean | null>(null);
  const [damage, setDamage] = useState("");
  const [amount, setAmount] = useState("");
  const [damagePhotos, setDamagePhotos] = useState<File[]>([]);
  const damagePaise = damaged ? (rupeesToPaise(amount) ?? 0) : 0;
  const lateHours = Math.floor((now - Date.parse(booking.returnAt)) / 3_600_000);
  const damageDone =
    damaged === false ||
    (damaged === true &&
      damage.trim() !== "" &&
      rupeesToPaise(amount) !== null &&
      damagePhotos.length > 0);
  return (
    <form
      className="overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)]"
      onSubmit={(event) => {
        event.preventDefault();
        if (damaged === null) return form.fail("Say whether there is any damage");
        if (damaged) {
          if (!damage.trim()) return form.fail("Describe the damage");
          if (rupeesToPaise(amount) === null)
            return form.fail("Enter the damage amount in rupees");
          if (damagePhotos.length === 0) return form.fail("Add a photo of the damage");
        }
        void form.run(async () => {
          const claims = [];
          if (damaged) {
            const keys = [];
            for (const file of damagePhotos) keys.push(await putPrivate(file));
            claims.push({
              description: damage.trim(),
              amountPaise: rupeesToPaise(amount) ?? 0,
              photoKeys: keys,
            });
          }
          return recordReturn({
            bookingId: booking.id,
            damage: claims,
          });
        });
      }}
    >
      <TripHeader
        booking={booking}
        name={name}
        type={type}
        plate={plate}
        note={
          lateHours >= 1 ? (
            <p className="mt-1 w-fit rounded-full bg-[#fff1f2] px-2.5 py-1 text-[11px] font-bold text-[#be123c]">
              {lateHours} {lateHours === 1 ? "hour" : "hours"} late
            </p>
          ) : null
        }
        money={[{ label: "Damage", value: formatPaise(damagePaise), strong: true }]}
      />

      <fieldset
        disabled={form.pending}
        className="flex min-w-0 flex-col divide-y divide-line"
      >
        <div className="flex flex-col gap-3 p-4 sm:p-5">
          <StepTitle
            number={1}
            title="Any damage?"
            hint="Only charge for damage you can show in a photo."
            done={damageDone}
          />
          <div
            role="radiogroup"
            aria-label="Any damage"
            className="grid grid-cols-2 gap-2 sm:ml-10 sm:max-w-md"
          >
            {[
              { value: false, label: "No damage" },
              { value: true, label: "Add damage" },
            ].map((option) => {
              const on = damaged === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setDamaged(option.value)}
                  className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl! border text-[0.9375rem] font-semibold ${
                    on
                      ? option.value
                        ? "border-[#be123c]! bg-[#fff1f2]! text-[#be123c]!"
                        : "border-ok! bg-ok-soft! text-ok!"
                      : "border-line bg-white text-navy hover:border-sky-line"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          {damaged ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#fecdd3] bg-[#fff8f8] p-3.5 sm:ml-10">
              <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
                What is damaged
                <input
                  className={inputClass}
                  name="damage"
                  placeholder="Scratch on the left side panel"
                  maxLength={300}
                  value={damage}
                  onChange={(event) => setDamage(event.target.value)}
                />
              </label>
              <label className="flex max-w-[14rem] flex-col gap-1.5 text-sm font-semibold text-navy">
                Charge for it
                <span className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 z-10 -translate-y-1/2 text-sm font-semibold text-muted">
                    ₹
                  </span>
                  <input
                    className={`${inputClass} pl-8!`}
                    name="damageAmount"
                    inputMode="decimal"
                    placeholder="500"
                    value={amount}
                    onChange={(event) =>
                      setAmount(event.target.value.replace(/[^\d.]/g, ""))
                    }
                  />
                </span>
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold text-navy">
                  Photo of the damage
                </span>
                <div className="sm:[&>ul]:ml-0">
                  <PhotoTiles files={damagePhotos} onFiles={setDamagePhotos} max={4} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </fieldset>

      <footer className="flex flex-col gap-3 border-t border-line bg-[#fafcff] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="text-sm text-muted">
          {damagePaise > 0 ? (
            <>
              Collect{" "}
              <span className="font-bold text-[#be123c]">{formatPaise(damagePaise)}</span>{" "}
              for damage.
            </>
          ) : (
            <>Nothing to give back. The advance was part of the rent.</>
          )}
        </p>
        <button
          type="submit"
          className={`${buttonClass} max-sm:w-full sm:min-w-52`}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          {form.pending ? "Saving the return…" : "Record the return"}
        </button>
      </footer>
      {form.error ? (
        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          <FormNote error={form.error} />
        </div>
      ) : null}
    </form>
  );
}

function Earnings({ earnings }: { earnings: Desk["earnings"] }) {
  return (
    <div id="earnings" className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-[24px] bg-navy-deep p-6 text-white sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,rgba(34,197,94,0.35),transparent_45%),radial-gradient(circle_at_0%_120%,rgba(45,140,255,0.3),transparent_45%)]"
        />
        <div className="relative flex flex-col gap-1">
          <p className="text-sm font-semibold text-white/75">Total earnings</p>
          <p className="text-4xl font-extrabold tracking-tight">
            {formatPaise(earnings.completed.partnerPaise)}
          </p>
          <p className="text-sm text-white/75">
            From {earnings.completed.trips} completed{" "}
            {earnings.completed.trips === 1 ? "trip" : "trips"}
          </p>
        </div>
      </div>
      <Meter
        rows={[
          {
            label: "Completed",
            value: earnings.completed.partnerPaise,
            text: formatPaise(earnings.completed.partnerPaise),
          },
          {
            label: "Open",
            value: earnings.open.partnerPaise,
            text: formatPaise(earnings.open.partnerPaise),
          },
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Bucket
          title="Completed trips"
          text="Recorded for the shop."
          bucket={earnings.completed}
          partner
        />
        <Bucket
          title="Open bookings"
          text="Locked on unfinished trips."
          bucket={earnings.open}
          partner
        />
      </div>
    </div>
  );
}

function Bucket({
  title,
  text,
  bucket,
  partner,
}: {
  title: string;
  text: string;
  bucket: MoneyBucket;
  partner: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)]">
      <p className="text-sm font-bold text-navy">{title}</p>
      <p className="text-2xl font-extrabold tracking-tight text-navy">
        {formatPaise(partner ? bucket.partnerPaise : bucket.commissionPaise)}
      </p>
      <p className="text-xs text-muted">
        {bucket.trips} {bucket.trips === 1 ? "trip" : "trips"} · fee{" "}
        {formatPaise(bucket.commissionPaise)}
      </p>
      <p className="text-xs text-muted">{text}</p>
    </div>
  );
}

function Reviews({ desk }: { desk: Desk }) {
  const count = desk.reviews.length;
  const average = count ? desk.reviews.reduce((sum, r) => sum + r.rating, 0) / count : 0;
  const [filter, setFilter] = useState("all");
  const shown =
    filter === "comments" ? desk.reviews.filter((r) => r.comment.trim()) : desk.reviews;
  return (
    <div id="reviews" className="flex flex-col gap-4">
      <div className="grid gap-4 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8 sm:p-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-5xl font-extrabold tracking-tight text-navy">
            {count ? average.toFixed(1) : "—"}
          </p>
          <Stars value={Math.round(average)} />
          <p className="text-sm text-muted">
            {count} {count === 1 ? "review" : "reviews"}
          </p>
        </div>
        <ul className="flex flex-col gap-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const n = desk.reviews.filter((r) => r.rating === star).length;
            const pct = count ? Math.round((n / count) * 100) : 0;
            return (
              <li
                key={star}
                className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-sm"
              >
                <span className="font-semibold text-navy">
                  {star} <span className="text-star">★</span>
                </span>
                <span className="h-2 rounded-full bg-mist">
                  <span
                    className="block h-2 rounded-full bg-star"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="text-right text-muted">{pct}%</span>
              </li>
            );
          })}
        </ul>
      </div>
      {count ? (
        <FilterTabs
          tabs={[
            { id: "all", label: "All reviews", count },
            {
              id: "comments",
              label: "With comments",
              count: desk.reviews.filter((r) => r.comment.trim()).length,
            },
          ]}
          value={filter}
          onChange={setFilter}
        />
      ) : (
        <EmptyCard
          icon={<StarGlyph />}
          title="No reviews yet"
          text="Customers can review a trip after it is completed."
        />
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((review, index) => (
          <li
            key={`${review.vehicleId}-${index}`}
            className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-navy">
                {vehicleName(desk, review.vehicleId)}
              </span>
              <Stars value={review.rating} />
            </div>
            {review.comment.trim() ? (
              <p className="text-sm leading-6 text-navy/80">{review.comment}</p>
            ) : (
              <p className="text-sm text-muted">No comment.</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="text-base tracking-wide" aria-label={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= value ? "text-star" : "text-line"}>
          ★
        </span>
      ))}
    </span>
  );
}

/** Every booking for the shop, sorted into Upcoming, Ongoing, Completed and Other. */
function Bookings({ desk }: { desk: Desk }) {
  const [tab, setTab] = useState("all");
  const groups: Record<string, (b: DeskBooking) => boolean> = {
    all: () => true,
    upcoming: (b) => ["REQUESTED", "CONFIRMED", "PAYMENT_PENDING"].includes(b.status),
    ongoing: (b) => ["ON_TRIP", "RETURNED"].includes(b.status),
    completed: (b) => b.status === "COMPLETED",
    other: (b) =>
      ![
        "REQUESTED",
        "CONFIRMED",
        "PAYMENT_PENDING",
        "ON_TRIP",
        "RETURNED",
        "COMPLETED",
      ].includes(b.status),
  };
  const shown = desk.bookings
    .filter(groups[tab] ?? groups.all!)
    .sort((a, b) =>
      tab === "upcoming"
        ? Date.parse(a.pickupAt) - Date.parse(b.pickupAt)
        : Date.parse(b.pickupAt) - Date.parse(a.pickupAt),
    );
  const tabs = [
    { id: "all", label: "All" },
    { id: "upcoming", label: "Upcoming" },
    { id: "ongoing", label: "Ongoing" },
    { id: "completed", label: "Completed" },
    { id: "other", label: "Cancelled" },
  ].map((t) => ({ ...t, count: desk.bookings.filter(groups[t.id]!).length }));
  return (
    <div id="bookings" className="flex flex-col gap-4">
      {desk.bookings.length > 0 ? (
        <FilterTabs tabs={tabs} value={tab} onChange={setTab} />
      ) : null}
      {desk.bookings.length === 0 ? (
        <EmptyCard
          art="/art/pack/scooty-blue.webp"
          title="No bookings yet"
          text={
            desk.vehicles.length > 0
              ? "New bookings for your vehicles show up here."
              : "Add a vehicle so customers can book it."
          }
          action={{
            href: "/partner?view=vehicles",
            label: desk.vehicles.length > 0 ? "View your vehicles" : "Add a vehicle",
          }}
        />
      ) : shown.length === 0 ? (
        <EmptyCard
          icon={<CalendarGlyph big />}
          title={`No ${tab === "other" ? "cancelled" : tab} bookings`}
          text="Choose another filter to see the rest."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((booking) => (
            <li key={booking.id}>
              <BookingRow desk={desk} booking={booking} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BookingRow({ desk, booking }: { desk: Desk; booking: DeskBooking }) {
  const [open, setOpen] = useState(false);
  const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
  const next = nextStep(booking.status);
  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-3 shadow-[0_4px_16px_rgba(9,38,91,0.05)] transition-shadow hover:shadow-[0_8px_24px_rgba(9,38,91,0.1)] sm:p-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open booking ${shortId(booking.id)}`}
        className="flex! w-full! items-start gap-3 rounded-xl! border-0! bg-transparent! p-0! text-left! font-normal! text-navy! shadow-none! hover:bg-transparent!"
      >
        <VehicleThumb type={vehicle?.type ?? "scooter"} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-start justify-between gap-2">
            <span className="truncate text-base font-bold text-navy">
              {vehicleName(desk, booking.vehicleId)}
            </span>
            <StatusPill status={booking.status} />
          </span>
          <span className="text-xs font-semibold text-muted">{shortId(booking.id)}</span>
          <span className="flex items-center gap-1.5 text-sm text-navy">
            <CalendarGlyph />
            {dayRange(booking.pickupAt, booking.returnAt)}
          </span>
        </span>
      </button>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-lg font-extrabold text-navy">
          {formatPaise(pickupBalancePaise(booking.partnerPayablePaise, booking.depositPaise))}
          <span className="ml-1 text-xs font-medium text-muted">to collect</span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          {booking.customerPhone ? (
            <CallLink phone={booking.customerPhone} name={booking.customerName} />
          ) : null}
          {next ? (
            <Link
              href={next.href}
              className="inline-flex min-h-10 items-center rounded-lg bg-sky px-3 text-sm font-bold text-blue hover:bg-blue hover:text-white"
            >
              {next.label} →
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex! min-h-10 items-center rounded-lg! border-0! bg-mist! px-3! text-sm font-bold text-navy! hover:bg-sky! hover:text-blue!"
            >
              Details →
            </button>
          )}
        </div>
      </div>
      {open ? (
        <Modal title={`Booking ${shortId(booking.id)}`} onClose={() => setOpen(false)}>
          <BookingDetails desk={desk} booking={booking} />
        </Modal>
      ) : null}
    </article>
  );
}

const PhoneGlyph = () => (
  <Glyph className="size-5">
    <path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z" />
  </Glyph>
);

/** Opens the phone's dialer with the customer's number. */
function CallLink({ phone, name }: { phone: string; name?: string }) {
  return (
    <a
      href={`tel:${phone.replace(/[^+\d]/g, "")}`}
      aria-label={`Call ${name || "the customer"} on ${phone}`}
      title={`Call ${phone}`}
      className="inline-flex size-10 items-center justify-center rounded-full bg-ok-soft text-ok hover:bg-ok hover:text-white"
    >
      <PhoneGlyph />
    </a>
  );
}

function nextStep(status: string): { href: string; label: string } | null {
  if (status === "REQUESTED") return { href: "/partner", label: "Respond" };
  if (status === "CONFIRMED") return { href: "/partner?view=handover", label: "Hand over" };
  if (status === "ON_TRIP") return { href: "/partner?view=returns", label: "Take return" };
  return null;
}

const STATUS_NOTE: Record<string, string> = {
  REQUESTED: "The customer is waiting for you to accept or decline.",
  PAYMENT_PENDING: "Accepted. The customer still has to pay the advance.",
  CONFIRMED: "Paid and confirmed. Hand the vehicle over at pickup time.",
  ON_TRIP: "The customer has the vehicle. Take it back at return time.",
  RETURNED: "The vehicle is back. Settlement is in progress.",
  COMPLETED: "Trip finished and settled.",
  CANCELLED: "This booking was cancelled. Nothing to collect.",
  REJECTED: "You declined this request.",
  EXPIRED: "The request ran out of time before it was accepted.",
  NO_SHOW: "The customer did not come for pickup.",
  INCIDENT: "An incident was reported on this trip.",
  DISPUTED: "This trip is under review.",
};

const fullWhen = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** Everything the dealer knows about one booking, in a sheet over the list. */
function BookingDetails({ desk, booking }: { desk: Desk; booking: DeskBooking }) {
  const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
  const pickup = desk.pickups.find((point) => point.id === vehicle?.pickupPointId);
  const next = nextStep(booking.status);
  const closed = ["CANCELLED", "REJECTED", "EXPIRED"].includes(booking.status);
  const days = Math.max(
    1,
    Math.round((Date.parse(booking.returnAt) - Date.parse(booking.pickupAt)) / 86_400_000),
  );
  const rows = [
    { label: "Rent for the trip", value: formatPaise(booking.partnerPayablePaise) },
    { label: "Advance paid (part of rent)", value: formatPaise(booking.depositPaise) },
    { label: "Booking fee (to Dwijo)", value: formatPaise(booking.bookingFeePaise) },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <VehicleThumb type={vehicle?.type ?? "scooter"} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-lg font-extrabold text-navy">
            {vehicleName(desk, booking.vehicleId)}
          </p>
          {vehicle?.registrationNumber ? (
            <p className="text-xs font-bold tracking-wide text-muted uppercase">
              {vehicle.registrationNumber}
            </p>
          ) : null}
          <div>
            <StatusPill status={booking.status} />
          </div>
        </div>
      </div>

      <p className="rounded-xl bg-mist px-3 py-2.5 text-sm leading-6 text-navy">
        {STATUS_NOTE[booking.status] ?? statusLabel[booking.status] ?? booking.status}
      </p>

      {booking.customerPhone ? (
        <div className="flex items-center gap-3 rounded-2xl border border-line p-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-semibold text-muted">Booked by</span>
            <span className="truncate text-sm font-bold text-navy">
              {booking.customerName || "Customer"}
            </span>
            <span className="text-sm text-navy">{booking.customerPhone}</span>
          </div>
          <CallLink phone={booking.customerPhone} name={booking.customerName} />
        </div>
      ) : null}

      <section className="flex flex-col rounded-2xl border border-line">
        <div className="flex items-start gap-3 p-3">
          <span className="mt-1 size-2.5 shrink-0 rounded-full bg-blue" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-muted">Pickup</span>
            <span className="text-sm font-bold text-navy">
              {fullWhen.format(new Date(booking.pickupAt))}
            </span>
            {pickup ? <span className="text-xs text-muted">{pickup.name}</span> : null}
          </div>
        </div>
        <div className="flex items-start gap-3 border-t border-line p-3">
          <span className="mt-1 size-2.5 shrink-0 rounded-full border-2 border-blue" />
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-muted">Return</span>
            <span className="text-sm font-bold text-navy">
              {fullWhen.format(new Date(booking.returnAt))}
            </span>
          </div>
        </div>
        <p className="border-t border-line px-3 py-2 text-xs font-semibold text-muted">
          {days} {days === 1 ? "day" : "days"}
        </p>
      </section>

      {booking.status === "REQUESTED" && booking.acceptBy ? (
        <p className="rounded-xl bg-[#fff4dc] px-3 py-2.5 text-sm font-semibold text-[#b45309]">
          Accept by {fullWhen.format(new Date(booking.acceptBy))}
        </p>
      ) : null}

      <section className="flex flex-col gap-2 rounded-2xl border border-line p-3">
        {rows.map((row) => (
          <p key={row.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">{row.label}</span>
            <span className="font-semibold text-navy">{row.value}</span>
          </p>
        ))}
        <p className="mt-1 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-sm font-bold text-navy">
            {closed ? "Nothing to collect" : "Collect at handover"}
          </span>
          <span
            className={`text-lg font-extrabold ${closed ? "text-muted line-through" : "text-navy"}`}
          >
            {formatPaise(pickupBalancePaise(booking.partnerPayablePaise, booking.depositPaise))}
          </span>
        </p>
      </section>

      <p className="text-xs text-muted">Booking ID {booking.id}</p>

      {next ? (
        <Link
          href={next.href}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-4 text-base font-bold text-white hover:bg-navy"
        >
          {next.label} →
        </Link>
      ) : null}
    </div>
  );
}

/** Store profile hub: the shop card and every setup page with its state. */
function StoreProfile({ desk }: { desk: Desk }) {
  const approved = desk.shopStatus === "approved";
  const rows = [
    {
      href: "/partner?view=pickups",
      icon: <PinGlyph className="size-5" />,
      label: "Pickup points",
      note: `${desk.pickups.length} saved`,
    },
    {
      href: "/partner?view=reviews",
      icon: <StarGlyph />,
      label: "Reviews and ratings",
      note: `${desk.reviews.length} reviews`,
    },
    {
      href: "/partner?view=settings",
      icon: <GearGlyph />,
      label: "Settings",
      note: "Account and deletion",
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)]">
        <ShopCoverEditor currentUrl={desk.shopPhoto} shopName={desk.shopName} />
        <div className="relative flex flex-col gap-2 px-5 pt-11 pb-5">
          <span className="absolute -top-9 left-5 flex size-[4.5rem] items-center justify-center rounded-[22px] border-4 border-white bg-sky text-blue shadow-[0_10px_24px_rgba(9,38,91,0.18)]">
            <StoreGlyph />
          </span>
          <p className="text-2xl font-extrabold tracking-tight text-navy">
            {desk.shopName}
          </p>
          <span
            className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${
              approved ? "bg-ok-soft text-ok" : "bg-[#fff4dc] text-[#b45309]"
            }`}
          >
            {approved ? "Approved dealer" : "Waiting for approval"}
          </span>
          {desk.pickups[0] ? (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <PinGlyph className="size-4" />
              {desk.pickups[0].address}
            </p>
          ) : null}
        </div>
      </div>
      {/* Wider screens have these as tabs. */}
      <ul className="overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)] md:hidden">
        {rows.map((row) => (
          <li key={row.href} className="border-b border-line last:border-0">
            <Link
              href={row.href}
              className="flex min-h-16 items-center gap-3 px-4 hover:bg-mist"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-sky text-blue">
                {row.icon}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="text-[0.9375rem] font-bold text-navy">{row.label}</span>
                <span className="text-xs text-muted">{row.note}</span>
              </span>
              <span className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShopCoverEditor({
  currentUrl,
  shopName,
}: {
  currentUrl: string;
  shopName: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const source = previewUrl || currentUrl;

  return (
    <div className="relative h-32 overflow-hidden bg-linear-to-br from-[#0b2a6b] via-[#0a4fd0] to-[#2d8cff] sm:h-40">
      {source ? (
        <Image
          src={source}
          alt={`${shopName} shop`}
          fill
          unoptimized
          sizes="(max-width: 768px) 100vw, 700px"
          className="object-cover"
        />
      ) : null}
      <div className="absolute inset-0 bg-linear-to-t from-[#051b3f]/45 via-transparent to-black/10" />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="sr-only"
        aria-label="Choose shop cover photo"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          event.target.value = "";
          if (!picked) return;
          if (picked.type !== "image/jpeg" && picked.type !== "image/png") {
            setError("Choose a JPEG or PNG photo");
            return;
          }
          setError("");
          setStage("");
          setFile(picked);
          setPreviewUrl(URL.createObjectURL(picked));
          setEditing(true);
        }}
      />
      <div className="absolute right-3 bottom-3 flex max-w-[calc(100%-1.5rem)] flex-col items-end gap-2">
        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-danger shadow-lg"
          >
            {error}
          </p>
        ) : null}
        {editing && file ? (
          <div className="flex flex-wrap justify-end gap-2 rounded-xl bg-white/95 p-2 shadow-lg backdrop-blur">
            <button
              type="button"
              disabled={pending}
              className="min-h-9 rounded-lg px-3 text-sm font-semibold text-navy hover:bg-mist disabled:opacity-60"
              onClick={() => {
                setFile(null);
                setPreviewUrl("");
                setEditing(false);
                setError("");
                setStage("");
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              className="min-h-9 rounded-lg bg-blue px-3 text-sm font-bold text-white hover:bg-ink disabled:opacity-60"
              onClick={() => {
                setPending(true);
                setError("");
                void (async () => {
                  try {
                    const [photoKey] = await publishPhotos([file], setStage);
                    if (!photoKey) throw new Error("The photo did not upload");
                    setStage("Saving shop photo…");
                    const result = await saveShopPhoto(photoKey);
                    if (!result.ok) throw new Error(result.error);
                    setStage("Photo updated");
                    setEditing(false);
                    router.refresh();
                  } catch (reason) {
                    setError(
                      reason instanceof Error
                        ? reason.message
                        : "The photo could not be saved",
                    );
                  } finally {
                    setPending(false);
                  }
                })();
              }}
            >
              {pending ? stage || "Saving…" : "Save photo"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={pending}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/50 bg-white/95 px-3.5 text-sm font-bold text-navy shadow-lg backdrop-blur hover:bg-white disabled:opacity-60"
            onClick={() => inputRef.current?.click()}
          >
            <CameraGlyph />
            {currentUrl ? "Change photo" : "Add shop photo"}
          </button>
        )}
      </div>
    </div>
  );
}

function FilterTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-1 sm:px-1 [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const on = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.id)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full! border px-4 text-sm font-semibold ${
              on
                ? "border-blue! bg-sky! text-blue!"
                : "border-line bg-white text-navy hover:border-sky-line"
            }`}
          >
            {tab.label}
            {tab.count ? (
              <span className={`text-xs font-bold ${on ? "text-blue" : "text-muted"}`}>
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function EmptyCard({
  icon,
  art,
  title,
  text,
  action,
}: {
  icon?: ReactNode;
  art?: string;
  title: string;
  text: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[22px] border border-line bg-white px-6 py-10 text-center shadow-[0_8px_28px_rgba(9,38,91,0.06)]">
      {art ? (
        <span className="mb-3 flex size-40 items-center justify-center rounded-full bg-[radial-gradient(circle,#dceaff_0%,#f3f8ff_70%)]">
          <Image
            src={art}
            alt=""
            width={240}
            height={180}
            sizes="9rem"
            className="w-32 object-contain mix-blend-multiply"
          />
        </span>
      ) : (
        <span className="mb-1 flex size-16 items-center justify-center rounded-[20px] bg-sky text-blue">
          {icon}
        </span>
      )}
      <p className="text-lg font-extrabold tracking-tight text-navy">{title}</p>
      <p className="max-w-sm text-[0.9375rem] leading-6 text-muted">{text}</p>
      {action ? (
        <Link
          href={action.href}
          className="mt-3 inline-flex min-h-12 items-center justify-center rounded-[14px] bg-blue px-6 text-[0.9375rem] font-bold text-white max-sm:w-full"
        >
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

const ART: Record<string, string> = {
  car: "/art/pack/car-white-suv.webp",
  bike: "/art/pack/bike-blue.webp",
  scooter: "/art/pack/scooty-blue.webp",
};

function VehicleThumb({ type, size = "md" }: { type: string; size?: "md" | "lg" }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-linear-to-br from-[#eef4ff] to-white ring-1 ring-line ${
        size === "lg" ? "h-20 w-24" : "h-16 w-20"
      }`}
    >
      <Image
        src={ART[type] ?? ART.scooter!}
        alt=""
        width={160}
        height={120}
        sizes="6rem"
        className="h-full w-full object-contain p-1 mix-blend-multiply"
      />
    </span>
  );
}

const PILL: Record<string, string> = {
  REQUESTED: "bg-sky text-blue",
  PAYMENT_PENDING: "bg-[#fff4dc] text-[#b45309]",
  CONFIRMED: "bg-ok-soft text-ok",
  ON_TRIP: "bg-[#fff4dc] text-[#b45309]",
  RETURNED: "bg-[#e3f8f4] text-[#0f766e]",
  COMPLETED: "bg-[#e6f8ec] text-[#15803d]",
  NO_SHOW: "bg-[#fff1f2] text-[#be123c]",
  INCIDENT: "bg-[#fff1f2] text-[#be123c]",
  DISPUTED: "bg-[#fff1f2] text-[#be123c]",
};

function StatusPill({ status }: { status: string }) {
  const label = status === "ON_TRIP" ? "In progress" : (statusLabel[status] ?? status);
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${PILL[status] ?? "bg-mist text-muted"}`}
    >
      {label}
    </span>
  );
}

function shortId(id: string): string {
  return `#${id.slice(-6).toUpperCase()}`;
}

const shortDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

function dayRange(from: string, to: string): string {
  const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000;
  const span = Math.max(1, Math.round(hours / 24));
  return `${shortDay.format(new Date(from))} – ${shortDay.format(new Date(to))} (${span} ${span === 1 ? "day" : "days"})`;
}

function Glyph({
  children,
  className = "size-4",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
const CalendarGlyph = ({ big = false }: { big?: boolean }) => (
  <Glyph className={big ? "size-7" : "size-4 text-muted"}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Glyph>
);
const StarGlyph = () => (
  <Glyph className="size-5">
    <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 3 1-6.2L3 9.7l6.2-.9z" />
  </Glyph>
);
const GearGlyph = () => (
  <Glyph className="size-5">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
  </Glyph>
);
const StoreGlyph = () => (
  <Glyph className="size-8">
    <path d="M3 9 5 4h14l2 5" />
    <path d="M4 9v11h16V9" />
    <path d="M3 9h18M9 20v-6h6v6" />
  </Glyph>
);
const PlusGlyph = () => (
  <Glyph className="size-5">
    <path d="M12 5v14M5 12h14" />
  </Glyph>
);
const CameraGlyph = () => (
  <Glyph className="size-4">
    <path d="M4 8.5h3l1.5-2h7l1.5 2h3v10H4z" />
    <circle cx="12" cy="13.5" r="3" />
  </Glyph>
);

function useForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return {
    error,
    pending,
    fail(message: string) {
      setError(message);
    },
    /** Runs the work, then refreshes the page. `onDone` runs only when it worked. */
    async run(work: () => Promise<ActionResult>, onDone?: () => void) {
      setPending(true);
      setError("");
      try {
        const result = await work();
        setPending(false);
        if (!result.ok) setError(result.error);
        else {
          onDone?.();
          router.refresh();
        }
      } catch (caught) {
        setPending(false);
        setError(caught instanceof Error ? caught.message : "Request failed");
      }
    },
  };
}

function FormNote({ error, title }: { error: string; title?: string }) {
  if (!error) return null;
  if (!title) {
    return (
      <p
        role="alert"
        className="rounded-xl bg-[#fff1f2] px-3 py-2 text-sm font-medium text-[#9f1239]"
      >
        {error}
      </p>
    );
  }
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-2xl border border-[#fecdd3] bg-[#fff1f2] px-4 py-3 text-[#9f1239]"
    >
      <Glyph className="mt-0.5 size-5 shrink-0">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5h.01" />
      </Glyph>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-bold">{title}</span>
        <span className="text-sm">{friendlyError(error)}</span>
      </span>
    </div>
  );
}

/** Server messages, with the next step added where there is an obvious one. */
function friendlyError(error: string): string {
  if (/registration number is already listed/i.test(error)) {
    return "This registration number is already on Dwijo. Check the number, or edit that vehicle in your list.";
  }
  if (/those dates are already taken/i.test(error)) {
    return "That vehicle is already booked or blocked then. Pick another time window.";
  }
  if (/failed to fetch|network|request failed/i.test(error)) {
    return "We couldn't reach the server. Check your connection and try again. Nothing was saved.";
  }
  return error;
}

/** A green note above the list after a save. It closes by itself. */
function SuccessNote({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-[#bbf7d0] bg-[#ecfdf3] px-4 py-3 text-[#166534]"
    >
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-white">
        <Glyph className="size-3.5">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </Glyph>
      </span>
      <span className="flex-1 text-sm font-semibold leading-6">{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close message"
        className="-m-1 flex size-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/60"
      >
        <Glyph className="size-4">
          <path d="M6 6l12 12M18 6 6 18" />
        </Glyph>
      </button>
    </div>
  );
}

function fieldsFrom(data: FormData, fallback: DeskVehicle) {
  return {
    pickupPointId: String(data.get("pickupPointId") ?? fallback.pickupPointId),
    type: String(data.get("type") ?? fallback.type),
    brand: String(data.get("brand") ?? fallback.brand),
    model: String(data.get("model") ?? fallback.model),
    registrationNumber: String(
      data.get("registrationNumber") ?? fallback.registrationNumber,
    ),
    fuelRule: String(data.get("fuelRule") ?? fallback.fuelRule),
    day: String(data.get("day") ?? ""),
    // An empty half-day box sends the suggested price in a hidden field after it.
    halfDay:
      data
        .getAll("halfDay")
        .map(String)
        .find((value) => value.trim() !== "") ?? "",
    deposit: String(data.get("deposit") ?? ""),
    lateFee: String(data.get("lateFee") ?? ""),
  };
}

function vehicleName(desk: Desk, vehicleId: string): string {
  const vehicle = desk.vehicles.find((row) => row.id === vehicleId);
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle";
}

function ownerName(desk: Desk, ownerType: string, ownerId: string): string {
  if (ownerType === "vehicle") return vehicleName(desk, ownerId);
  return "Shop";
}

function paperLabel(type: string): string {
  return papers.find((paper) => paper.value === type)?.label ?? type;
}

function expiryText(expiresAt: string, warning: "ok" | "soon" | "expired"): string {
  const when = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  }).format(new Date(expiresAt));
  if (warning === "expired") return `Expired on ${when}`;
  if (warning === "soon") return `Expires on ${when}. Renew it soon`;
  return `Expires on ${when}`;
}

async function putPrivate(picked: File): Promise<string> {
  // Phone photos can pass the 10 MB upload limit; shrink them like vehicle photos.
  const file =
    picked.type === "image/jpeg" || picked.type === "image/png"
      ? await shrinkPhoto(picked)
      : picked;
  if (
    file.type !== "image/jpeg" &&
    file.type !== "image/png" &&
    file.type !== "application/pdf"
  ) {
    throw new Error("Use a JPEG, PNG, or PDF");
  }
  const ticket = await presignUpload({
    kind: "documents",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.ok ? "Unexpected upload response" : ticket.error);
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) throw new Error("The file did not upload");
  return ticket.data.fileKey;
}

/** Longest side of a vehicle photo after shrinking. The site never shows one bigger. */
const PHOTO_EDGE = 2560;

/**
 * Phone cameras shoot 12 to 200 megapixels. Shrink the photo in the browser so the upload
 * is quick on mobile data and the server never gets a huge image. If the browser can't
 * read the photo, the original goes up as it is.
 */
async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 3_000_000) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.88),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

async function publishPhoto(picked: File): Promise<string> {
  if (picked.type !== "image/jpeg" && picked.type !== "image/png") {
    throw new Error("Use a JPEG or PNG photo");
  }
  const file = await shrinkPhoto(picked);
  const ticket = await presignUpload({
    kind: "photos",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.ok ? "Unexpected upload response" : ticket.error);
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) throw new Error("The photo did not upload");
  const finished = await finishVehiclePhoto({
    fileKey: ticket.data.fileKey,
    contentType: file.type,
  });
  if (!finished.ok) throw new Error(finished.error);
  return finished.key;
}
