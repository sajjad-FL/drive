"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { hoursOn, openAtWall, type WeekHour } from "@drivekhom/shared";
import { Icon } from "./brand";
import { DateSheet, openDates } from "./results-bar";

const OPEN_EVENT = "dk:edit-dates";
/** Set before the page reloads with new dates, so the dates stay in view after. */
const UPDATED = "dk:dates-updated";

/**
 * The trip dates on the vehicle page. Edit opens the calendar sheet, the same one as on
 * the results page, kept to the shop's hours. Applying reloads the page with the new
 * dates, so the price and the Book button follow.
 */
export function TripDates({
  path,
  pickup,
  ret,
  now,
  hours = [],
}: {
  path: string;
  /** "YYYY-MM-DDTHH:mm", India wall time. */
  pickup?: string;
  ret?: string;
  /** The shop's week. Pick-up and return must both fall when it is open. */
  hours?: readonly WeekHour[];
  /** India wall time when the page was made, so server and phone agree. */
  now: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const chosen = Boolean(pickup && ret);
  // Dates from a search can land when this shop is closed: say so, and offer to change them.
  const shut = chosen && (!openAtWall(pickup ?? "", hours) || !openAtWall(ret ?? "", hours));

  // With no dates yet, the sheet starts on the first open day from tomorrow.
  const tomorrow = addDays(now.slice(0, 10), 1);
  const firstDay =
    Array.from({ length: 14 }, (_, index) => addDays(tomorrow, index)).find((day) =>
      hoursOn(day, hours),
    ) ?? tomorrow;
  const firstOpen = hoursOn(firstDay, hours);
  const firstTime =
    openAtWall(`${firstDay}T09:00`, hours) || !firstOpen ? "09:00" : firstOpen.opens;
  const from = pickup ?? `${firstDay}T${firstTime}`;
  const to = ret ?? addHours(from, 24);

  useEffect(() => {
    const show = () => openDates("start");
    window.addEventListener(OPEN_EVENT, show);
    if (sessionStorage.getItem(UPDATED)) {
      sessionStorage.removeItem(UPDATED);
      document.getElementById("dates")?.scrollIntoView({ block: "start" });
    }
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  return (
    <section
      id="dates"
      aria-busy={pending}
      className="flex min-w-0 scroll-mt-20 flex-col gap-3 rounded-2xl border border-line p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          <Icon name="calendar" className="size-5 text-blue" />
          {chosen ? "Your dates" : "Choose your dates"}
        </h2>
        {chosen ? (
          <button
            type="button"
            onClick={() => openDates("start")}
            className="inline-flex! min-h-10 items-center gap-1.5 rounded-full! bg-sky! px-3.5! text-sm font-bold text-blue! hover:bg-sky-line!"
          >
            <Icon name="calendar" className="size-4" />
            Edit
          </button>
        ) : null}
      </div>
      {chosen && pickup && ret ? (
        <button
          type="button"
          onClick={() => openDates("start")}
          aria-label="Change your dates"
          className={`block! w-full bg-transparent! p-0! text-left transition-opacity ${pending ? "opacity-50" : ""}`}
        >
          <Summary pickup={pickup} ret={ret} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => openDates("start")}
          className="inline-flex! min-h-12 w-full items-center justify-center gap-2 rounded-xl! bg-navy! px-5! text-[0.9375rem] font-bold text-white! hover:bg-ink!"
        >
          <Icon name="calendar" className="size-5" />
          Pick pick-up and return
        </button>
      )}
      {pending ? (
        <p role="status" className="text-sm font-semibold text-muted">
          Updating the price…
        </p>
      ) : shut ? (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          The shop is closed at these times. Tap Edit and pick when it is open.
        </p>
      ) : null}
      <DateSheet
        pickup={from}
        ret={to}
        hours={hours}
        applyLabel={chosen ? "Update price" : "See the price"}
        onApply={(start, end) =>
          startTransition(() => {
            sessionStorage.setItem(UPDATED, "1");
            router.replace(
              `${path}?pickup=${encodeURIComponent(start)}&return=${encodeURIComponent(end)}`,
              { scroll: false },
            );
          })
        }
      />
    </section>
  );
}

/** A button anywhere on the page that opens the date calendar. */
export function EditDatesButton({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
    >
      {children}
    </button>
  );
}

function Summary({ pickup, ret }: { pickup: string; ret: string }) {
  return (
    <div className="flex items-center gap-2">
      <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2">
        <span className="text-xs font-bold text-muted">Pick-up</span>
        <span className="text-sm font-bold">{dayLabel(pickup.slice(0, 10))}</span>
        <span className="text-xs text-navy/75">{timeLabel(pickup.slice(11, 16))}</span>
      </p>
      <span className="flex shrink-0 flex-col items-center gap-0.5">
        <span className="rounded-full bg-navy px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white">
          {lengthLabel(hoursBetween(pickup, ret))}
        </span>
        <span aria-hidden="true" className="text-muted">
          →
        </span>
      </span>
      <p className="flex flex-1 flex-col rounded-xl bg-mist px-3 py-2 text-right">
        <span className="text-xs font-bold text-muted">Return</span>
        <span className="text-sm font-bold">{dayLabel(ret.slice(0, 10))}</span>
        <span className="text-xs text-navy/75">{timeLabel(ret.slice(11, 16))}</span>
      </p>
    </div>
  );
}

function wallMs(wall: string): number {
  const [y = 0, mo = 1, d = 1] = wall.slice(0, 10).split("-").map(Number);
  const [h = 0, mi = 0] = (wall.slice(11, 16) || "00:00").split(":").map(Number);
  return Date.UTC(y, mo - 1, d, h, mi);
}

function toWall(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}

function addDays(day: string, count: number): string {
  return toWall(wallMs(day) + count * 86_400_000).slice(0, 10);
}

function addHours(wall: string, count: number): string {
  return toWall(wallMs(wall) + count * 3_600_000);
}

function hoursBetween(from: string, to: string): number {
  return Math.round((wallMs(to) - wallMs(from)) / 3_600_000);
}

function format(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(wallMs(day)).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
}

/** "Sun, 6 Dec" */
function dayLabel(day: string): string {
  return format(day, { weekday: "short", day: "numeric", month: "short" });
}

/** "9:00 AM" */
function timeLabel(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "12 h", "1 day", "2 days 6 h", "1 week". */
function lengthLabel(hours: number): string {
  if (hours < 24) return `${hours} h`;
  if (hours % 168 === 0) return `${hours / 168} week${hours === 168 ? "" : "s"}`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return `${days} ${days === 1 ? "day" : "days"}${rest ? ` ${rest} h` : ""}`;
}
