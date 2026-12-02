import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Desk, DeskBooking } from "../lib/partner-desk";
import { formatPaise } from "../lib/when";
import { DeskIcon } from "./desk-frame";

const DAY_MS = 24 * 60 * 60 * 1000;
const card =
  "rounded-[20px] border border-line bg-white p-4 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-5";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-5 text-[0.9375rem] font-bold whitespace-nowrap text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:brightness-110";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
const longDay = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});
const shortDay = new Intl.DateTimeFormat("en-IN", {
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

type Task = { id: string; kind: "pickup" | "return"; at: string; name: string; late: boolean };

/** The dealer's first page. `requests` is the live list of new requests. */
export function ShopDashboard({
  desk,
  now,
  requests,
}: {
  desk: Desk;
  now: Date;
  requests: ReactNode;
}) {
  const live = desk.vehicles.some((v) => v.listed && v.status === "approved");
  if (!live && desk.bookings.length === 0) {
    return (
      <>
        <div>
          <h1 className="text-[1.625rem] leading-tight font-extrabold tracking-tight text-navy sm:text-[1.875rem]">
            Welcome, {desk.shopName}
          </h1>
          <p className="mt-1 text-[0.9375rem] text-muted">Finish these steps to get your first booking</p>
        </div>
        <SetupCard desk={desk} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
          {requests}
          <div className={card}>
            <h2>Earnings</h2>
            <p className="mt-3 text-[1.625rem] leading-none font-extrabold tracking-tight text-navy">
              {formatPaise(desk.earnings.completed.partnerPaise)}
            </p>
            <p className="mt-2 text-sm text-muted">Starts with your first trip</p>
          </div>
        </div>
      </>
    );
  }

  const waiting = desk.bookings.filter((b) => b.status === "REQUESTED").length;
  const tasks = todayTasks(desk, now);
  const pickups = tasks.filter((t) => t.kind === "pickup").length;
  const returns = tasks.length - pickups;
  const fleet = fleetNow(desk, now);
  const rated = desk.reviews.length;
  const average = rated
    ? (desk.reviews.reduce((sum, review) => sum + review.rating, 0) / rated).toFixed(1)
    : "—";

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div>
          <h1 className="text-[1.625rem] leading-tight font-extrabold tracking-tight text-navy sm:text-[1.875rem]">
            Welcome back, {desk.shopName}
          </h1>
          <p className="mt-1 text-[0.9375rem] text-muted">
            {longDay.format(now)}
            {waiting ? ` · ${plural(waiting, "request")} waiting for you` : ""}
          </p>
        </div>
        <Link
          href={desk.pickups.length ? "/partner?view=vehicles" : "/partner?view=pickups"}
          className={primary}
        >
          <DeskIcon name="plus" className="size-5" />
          {desk.pickups.length ? "Add a vehicle" : "Add a pickup point"}
        </Link>
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="max-lg:order-2 lg:col-span-2">
          <StatStrip
            stats={[
              {
                label: "Today",
                value: String(tasks.length),
                hint: tasks.length
                  ? `${plural(pickups, "pickup")}, ${plural(returns, "return")}`
                  : "Nothing due",
              },
              {
                label: "Vehicles",
                value: String(desk.vehicles.length),
                hint: `${fleet.free} free right now`,
              },
              {
                label: "Earnings",
                value: formatPaise(desk.earnings.completed.partnerPaise),
                hint: `${formatPaise(desk.earnings.open.partnerPaise)} still open`,
              },
              {
                label: "Rating",
                value: average,
                hint: rated ? plural(rated, "review") : "No reviews yet",
              },
            ]}
          />
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <div className="max-lg:order-1">{requests}</div>
          <div className="max-lg:order-3">
            <Today tasks={tasks} now={now} />
          </div>
        </div>
        <div className="flex flex-col gap-4 max-lg:order-4 lg:gap-5">
          <DocumentAlert desk={desk} />
          <Fleet {...fleet} />
          <Week bookings={desk.bookings} now={now} />
        </div>
      </div>
    </>
  );
}

function SetupCard({ desk }: { desk: Desk }) {
  const approved = desk.vehicles.some((v) => v.status === "approved");
  const steps = [
    {
      title: "Pickup point",
      todo: "Add a pickup point",
      text: "Where customers collect the vehicle",
      done: desk.pickups.length > 0,
      action: { href: "/partner?view=pickups", label: "Add pickup point" },
    },
    {
      title: "First vehicle",
      todo: "Add your first vehicle",
      text: "Photos and a price per day",
      done: desk.vehicles.length > 0,
      action: { href: "/partner?view=vehicles", label: "Add vehicle" },
    },
    {
      title: "Documents",
      todo: "Upload documents",
      text: "Rental licence and vehicle papers",
      done: desk.documents.length > 0,
      action: { href: "/partner?view=documents", label: "Upload" },
    },
    {
      title: "Go live",
      todo: "Go live",
      text: approved
        ? "Your vehicle is approved. List it so customers can book."
        : "We approve your vehicle, then customers can book",
      done: false,
      action: approved ? { href: "/partner?view=vehicles", label: "List vehicle" } : null,
    },
  ];
  const done = steps.filter((step) => step.done).length;
  const left = steps.length - done;
  const next = steps.findIndex((step) => !step.done);
  return (
    <div className="grid overflow-hidden rounded-[22px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)] lg:grid-cols-[270px_minmax(0,1fr)]">
      <div className="flex flex-col justify-between gap-5 bg-navy-deep bg-[radial-gradient(circle_at_100%_0,rgba(45,140,255,0.6),transparent_60%)] p-4 text-white sm:p-6">
        <div className="flex items-center gap-4">
          <span
            role="img"
            aria-label={`${done} of ${steps.length} steps done`}
            className="grid size-[3.625rem] shrink-0 place-items-center rounded-full"
            style={{
              background: `conic-gradient(#5fb0ff ${(done / steps.length) * 100}%, rgba(255,255,255,0.18) 0)`,
            }}
          >
            <span
              aria-hidden="true"
              className="grid size-[2.875rem] place-items-center rounded-full bg-[#0c2c6c] text-sm font-extrabold"
            >
              {done}/{steps.length}
            </span>
          </span>
          <div>
            <h2 className="text-white">Set up your shop</h2>
            <p className="mt-0.5 text-sm text-white/75">
              {plural(left, "step")} to go
            </p>
          </div>
        </div>
        <span className="mx-auto hidden w-44 rounded-[18px] bg-white p-2 lg:block">
          <Image src="/art/scooter-blue.webp" alt="" width={320} height={240} sizes="11rem" className="h-auto w-full" />
        </span>
      </div>
      <ol className="flex flex-col justify-center gap-1 p-2.5 sm:p-4">
        {steps.map((step, index) => {
          const now = index === next;
          return (
            <li
              key={step.title}
              aria-current={now ? "step" : undefined}
              className={`relative flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-2xl border px-3 py-3 sm:px-3.5 ${
                now ? "border-sky-line bg-sky" : "border-transparent"
              }`}
            >
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-1/2 left-[1.8125rem] h-[calc(100%+0.25rem)] w-0.5 sm:left-[1.9375rem] ${
                    step.done ? "bg-[#86efac]" : "bg-line"
                  } ${now ? "max-sm:hidden" : ""}`}
                />
              ) : null}
              <span
                className={`relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                  step.done
                    ? "bg-[#16a34a] text-white"
                    : now
                      ? "bg-blue text-white ring-4 ring-blue/15"
                      : "bg-mist text-muted"
                }`}
              >
                {step.done ? <CheckGlyph /> : index + 1}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`text-[0.9375rem] font-bold ${step.done ? "text-muted" : "text-navy"}`}>
                  {step.done ? step.title : step.todo}
                </span>
                {step.done ? null : <span className="text-[max(0.8125rem,12px)] text-muted">{step.text}</span>}
              </span>
              {step.done ? (
                <span className="rounded-full bg-[#e6f8ec] px-2.5 py-1 text-xs font-bold text-[#15803d]">Done</span>
              ) : now && step.action ? (
                <Link href={step.action.href} className={`${primary} max-sm:w-full`}>
                  {step.action.label}
                </Link>
              ) : now ? (
                <span className="rounded-full bg-[#fff4dc] px-2.5 py-1 text-xs font-bold text-[#b45309]">
                  Waiting for approval
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StatStrip({ stats }: { stats: { label: string; value: string; hint: string }[] }) {
  return (
    <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] border border-line bg-line shadow-[0_8px_28px_rgba(9,38,91,0.06)] md:grid-cols-4">
      {stats.map((stat) => (
        <li key={stat.label} className="min-w-0 bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <p className="text-[max(0.8125rem,12px)] font-semibold text-muted">{stat.label}</p>
          <p className="mt-0.5 text-[1.375rem] leading-8 font-extrabold tracking-tight text-navy sm:text-[1.5625rem]">
            {stat.value}
          </p>
          <p className="text-[max(0.8125rem,12px)] text-muted">{stat.hint}</p>
        </li>
      ))}
    </ul>
  );
}

function Today({ tasks, now }: { tasks: Task[]; now: Date }) {
  const today = dayKey.format(now);
  return (
    <div className={card}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2>Today</h2>
        <Link href="/partner?view=bookings" className="text-[max(0.8125rem,12px)] font-bold text-blue hover:underline">
          All bookings →
        </Link>
      </div>
      {tasks.length === 0 ? (
        <p className="pt-2 text-sm text-muted">No pickups or returns left today.</p>
      ) : (
        <ul className="divide-y divide-line">
          {tasks.map((task) => {
            const at = new Date(task.at);
            return (
              <li key={`${task.kind}-${task.id}`} className="flex items-center gap-3 py-3 last:pb-0 sm:gap-4">
                <span className="w-[3.75rem] shrink-0 text-[max(0.8125rem,12px)] sm:w-[4.5rem] sm:text-sm font-extrabold text-navy uppercase">
                  {dayKey.format(at) === today ? clock.format(at) : shortDay.format(at)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[0.9375rem] leading-5 font-bold text-navy">{task.name}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-[max(0.8125rem,12px)] text-muted">
                    {task.kind === "pickup" ? "Pickup" : "Return"}
                    {task.late ? <span className="font-semibold text-[#b45309]">Overdue</span> : null}
                  </span>
                </span>
                <Link
                  href={task.kind === "pickup" ? "/partner?view=handover" : "/partner?view=returns"}
                  className="inline-flex min-h-10 shrink-0 items-center rounded-[10px] bg-sky px-3 text-[max(0.8125rem,12px)] font-bold text-blue hover:bg-blue hover:text-white"
                >
                  {task.kind === "pickup" ? "Hand over" : "Take return"}
                  <span aria-hidden="true" className="max-sm:hidden">&nbsp;→</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function DocumentAlert({ desk }: { desk: Desk }) {
  const expired = desk.documents.filter((doc) => doc.warning === "expired").length;
  const soon = desk.documents.filter((doc) => doc.warning === "soon").length;
  if (!expired && !soon) return null;
  const text = expired
    ? `${plural(expired, "document")} expired`
    : `${plural(soon, "document")} ${soon === 1 ? "expires" : "expire"} soon`;
  return (
    <Link
      href="/partner?view=documents"
      className="flex min-h-12 items-center gap-3 rounded-2xl bg-[#fff4dc] px-4 py-3 text-sm font-semibold text-[#7c4a03] hover:bg-[#ffecc2]"
    >
      <DeskIcon name="file" className="size-5 shrink-0" />
      {text}
      <span className="ml-auto font-extrabold whitespace-nowrap text-[#b45309]">Renew →</span>
    </Link>
  );
}

function Fleet({ free, booked, blocked, hidden }: ReturnType<typeof fleetNow>) {
  const rows = [
    { label: "Free", value: free, color: "bg-[#22c55e]", always: true },
    { label: "Booked now", value: booked, color: "bg-blue", always: true },
    { label: "Blocked", value: blocked, color: "bg-[#f59e0b]", always: false },
    { label: "Not live", value: hidden, color: "bg-[#cbd5e1]", always: false },
  ].filter((row) => row.always || row.value > 0);
  return (
    <div className={card}>
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2>Your vehicles</h2>
        <Link href="/partner?view=vehicles" className="text-[max(0.8125rem,12px)] font-bold text-blue hover:underline">
          View all →
        </Link>
      </div>
      <div aria-hidden="true" className="mb-3 flex h-2.5 gap-[3px] overflow-hidden rounded-full bg-mist">
        {rows.map((row) =>
          row.value ? <span key={row.label} className={row.color} style={{ flex: row.value }} /> : null,
        )}
      </div>
      <ul>
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2.5 py-1 text-sm font-medium text-navy">
            <span aria-hidden="true" className={`size-2.5 rounded-full ${row.color}`} />
            {row.label}
            <span className="ml-auto font-extrabold">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Week({ bookings, now }: { bookings: DeskBooking[]; now: Date }) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(now.getTime() + index * DAY_MS);
    const key = dayKey.format(day);
    return {
      key,
      label: weekday.format(day),
      count: bookings.filter(
        (b) =>
          ["REQUESTED", "CONFIRMED", "ON_TRIP"].includes(b.status) &&
          dayKey.format(new Date(b.pickupAt)) === key,
      ).length,
    };
  });
  const max = Math.max(1, ...days.map((day) => day.count));
  return (
    <div className={card}>
      <h2>Pickups, next 7 days</h2>
      <ul className="mt-3.5 grid grid-cols-7 gap-1.5">
        {days.map((day, index) => (
          <li key={day.key} className="text-center">
            <span aria-hidden="true" className="flex h-[4.5rem] items-end">
              <span
                className={`w-full rounded-lg ${index === 0 && day.count ? "bg-blue" : day.count ? "bg-[#cfe0ff]" : "bg-[#e8eef8]"}`}
                style={{ height: day.count ? `${(day.count / max) * 100}%` : "4px" }}
              />
            </span>
            <span className="mt-1.5 block text-[max(0.8125rem,12px)] font-extrabold text-navy">{day.count}</span>
            <span className={`block text-xs font-semibold ${index === 0 ? "text-blue" : "text-muted"}`}>
              {day.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pickups and returns due by the end of today, with the overdue ones first. */
function todayTasks(desk: Desk, now: Date): Task[] {
  const today = dayKey.format(now);
  const tasks: Task[] = [];
  for (const booking of desk.bookings) {
    const kind =
      booking.status === "CONFIRMED" ? "pickup" : booking.status === "ON_TRIP" ? "return" : null;
    if (!kind) continue;
    const at = kind === "pickup" ? booking.pickupAt : booking.returnAt;
    if (dayKey.format(new Date(at)) > today) continue;
    const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
    tasks.push({
      id: booking.id,
      kind,
      at,
      name: vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle",
      late: Date.parse(at) < now.getTime(),
    });
  }
  return tasks.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function fleetNow(desk: Desk, now: Date) {
  const at = now.getTime();
  const covers = (from: string, to: string) => Date.parse(from) <= at && at < Date.parse(to);
  const count = { free: 0, booked: 0, blocked: 0, hidden: 0 };
  for (const vehicle of desk.vehicles) {
    const taken = desk.bookings.some(
      (b) =>
        b.vehicleId === vehicle.id &&
        (b.status === "ON_TRIP" ||
          (b.status === "CONFIRMED" && covers(b.pickupAt, b.returnAt))),
    );
    if (taken) count.booked += 1;
    else if (!vehicle.listed || vehicle.status !== "approved") count.hidden += 1;
    else if (desk.blocks.some((b) => b.vehicleId === vehicle.id && covers(b.from, b.to))) {
      count.blocked += 1;
    } else count.free += 1;
  }
  return count;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function CheckGlyph() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-[1.125rem]"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 12 5 5 9-10" />
    </svg>
  );
}
