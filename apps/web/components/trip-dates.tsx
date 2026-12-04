"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Icon } from "./brand";

const OPEN_EVENT = "dk:edit-dates";
/** Set before the page reloads with new dates, so the dates stay in view after. */
const UPDATED = "dk:dates-updated";
const TIMES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(
  (hour) => `${String(hour).padStart(2, "0")}:00`,
);
const LENGTHS = [12, 24, 48, 72, 96, 120, 144, 168, 240, 336, 504, 720];
const DAY_CHIPS = 7;

/**
 * The trip dates on the vehicle page. Edit opens the picker in place; Update price
 * reloads the page with the new dates, so the price and the Book button follow.
 */
export function TripDates({
  path,
  pickup,
  ret,
  now,
}: {
  path: string;
  /** "YYYY-MM-DDTHH:mm", India wall time. */
  pickup?: string;
  ret?: string;
  /** India wall time when the page was made, so server and phone agree. */
  now: string;
}) {
  const chosen = Boolean(pickup && ret);
  const [open, setOpen] = useState(!chosen);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, show);
    if (sessionStorage.getItem(UPDATED)) {
      sessionStorage.removeItem(UPDATED);
      document.getElementById("dates")?.scrollIntoView({ block: "start" });
    }
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, []);

  return (
    <section id="dates" className="flex min-w-0 scroll-mt-20 flex-col gap-3 rounded-2xl border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          <Icon name="calendar" className="size-5 text-blue" />
          {chosen ? "Your dates" : "Choose your dates"}
        </h2>
        {chosen && !open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex! min-h-10 items-center gap-1.5 rounded-full! bg-sky! px-3.5! text-sm font-bold text-blue! hover:bg-sky-line!"
          >
            <Icon name="calendar" className="size-4" />
            Edit
          </button>
        ) : null}
      </div>
      {chosen && pickup && ret && !open ? <Summary pickup={pickup} ret={ret} /> : null}
      {open ? (
        <Picker
          path={path}
          pickup={pickup}
          ret={ret}
          now={now}
          onCancel={chosen ? () => setOpen(false) : undefined}
        />
      ) : null}
    </section>
  );
}

/** A button anywhere on the page that opens the date picker and scrolls to it. */
export function EditDatesButton({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        window.dispatchEvent(new Event(OPEN_EVENT));
        document.getElementById("dates")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }}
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

function Picker({
  path,
  pickup,
  ret,
  now,
  onCancel,
}: {
  path: string;
  pickup?: string;
  ret?: string;
  now: string;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const today = now.slice(0, 10);
  const tomorrow = addDays(today, 1);
  const [day, setDay] = useState(pickup && pickup.slice(0, 10) >= today ? pickup.slice(0, 10) : tomorrow);
  const [time, setTime] = useState(pickup ? pickup.slice(11, 16) : "09:00");
  const [hours, setHours] = useState(pickup && ret ? Math.max(1, hoursBetween(pickup, ret)) : 24);

  const days = Array.from({ length: DAY_CHIPS }, (_, index) => addDays(today, index));
  if (!days.includes(day)) days.push(day);
  const times = TIMES.includes(time) ? TIMES : [...TIMES, time].sort();
  const lengths = LENGTHS.includes(hours) ? LENGTHS : [...LENGTHS, hours].sort((a, b) => a - b);
  const step = lengths.indexOf(hours);

  const start = `${day}T${time}`;
  const end = addHours(start, hours);
  const past = start <= now;
  const unchanged = start === pickup && end === ret;

  function pickDay(value: string) {
    setDay(value);
    // Today's past hours can't be picked: move to the next free one.
    if (`${value}T${time}` <= now) {
      const free = TIMES.find((slot) => `${value}T${slot}` > now);
      if (free) setTime(free);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-xs font-extrabold tracking-wide text-muted uppercase">
          Pick-up day
        </legend>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {days.map((value) => (
            <Chip
              key={value}
              on={value === day}
              onClick={() => pickDay(value)}
              label={value === today ? `Today, ${dayLabel(value)}` : dayLabel(value)}
              wide
            >
              <span className="text-[11px] font-bold opacity-80">
                {value === today ? "Today" : value === tomorrow ? "Tmrw" : weekday(value)}
              </span>
              <span className="text-base leading-tight font-extrabold">{Number(value.slice(8, 10))}</span>
              <span className="text-[11px] font-semibold opacity-80">{month(value)}</span>
            </Chip>
          ))}
          <label className="relative flex min-w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border border-dashed border-sky-line px-2 py-2 text-blue">
            <Icon name="calendarAdd" className="size-5" />
            <span className="text-[11px] font-bold">Other</span>
            <input
              type="date"
              aria-label="Another pick-up day"
              min={today}
              value={day}
              onChange={(event) => event.target.value && pickDay(event.target.value)}
              className="absolute! inset-0! h-full! w-full! cursor-pointer opacity-0"
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-xs font-extrabold tracking-wide text-muted uppercase">
          Pick-up time
        </legend>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {times.map((value) => (
            <Chip
              key={value}
              on={value === time}
              disabled={`${day}T${value}` <= now}
              onClick={() => setTime(value)}
            >
              <span className="text-sm font-bold whitespace-nowrap">{timeLabel(value)}</span>
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-extrabold tracking-wide text-muted uppercase">How long</p>
        <div className="flex items-center gap-3 rounded-2xl bg-mist p-2">
          <StepButton
            label="Shorter"
            disabled={step <= 0}
            onClick={() => setHours(lengths[step - 1] ?? hours)}
          >
            −
          </StepButton>
          <p className="flex flex-1 flex-col items-center text-center" aria-live="polite">
            <span className="text-lg leading-tight font-extrabold text-navy">{lengthLabel(hours)}</span>
            <span className="text-xs text-muted">
              Return {dayLabel(end.slice(0, 10))}, {timeLabel(end.slice(11, 16))}
            </span>
          </p>
          <StepButton
            label="Longer"
            disabled={step >= lengths.length - 1}
            onClick={() => setHours(lengths[step + 1] ?? hours)}
          >
            +
          </StepButton>
        </div>
      </div>

      {past ? (
        <p role="alert" className="text-sm font-semibold text-[#b42318]">
          That time has passed. Pick a later time.
        </p>
      ) : null}

      <div className="flex gap-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex! min-h-12 items-center justify-center rounded-xl! border! border-line! bg-white! px-4! text-[0.9375rem] font-bold text-navy! hover:bg-mist!"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="button"
          disabled={past || pending || unchanged}
          aria-busy={pending}
          onClick={() =>
            startTransition(() => {
              sessionStorage.setItem(UPDATED, "1");
              router.replace(
                `${path}?pickup=${encodeURIComponent(start)}&return=${encodeURIComponent(end)}`,
                { scroll: false },
              );
            })
          }
          className="inline-flex! min-h-12 flex-1 items-center justify-center gap-2 rounded-xl! bg-navy! px-5! text-[0.9375rem] font-bold text-white! hover:bg-ink! disabled:opacity-50"
        >
          {pending ? "Updating the price…" : pickup ? "Update price" : "See the price"}
        </button>
      </div>
    </div>
  );
}

function Chip({
  on,
  disabled = false,
  wide = false,
  label,
  onClick,
  children,
}: {
  label?: string;
  on: boolean;
  disabled?: boolean;
  wide?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex! shrink-0 flex-col items-center justify-center rounded-2xl! border! px-3! py-2! transition-colors disabled:opacity-35 ${wide ? "min-w-16" : "min-h-11"} ${
        on
          ? "border-blue! bg-blue! text-white! shadow-[0_8px_18px_-10px_rgba(7,85,232,0.8)]"
          : "border-line! bg-white! text-navy! hover:border-sky-line!"
      }`}
    >
      {children}
    </button>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex! size-11 shrink-0 items-center justify-center rounded-xl! bg-white! text-2xl font-bold text-navy! shadow-sm hover:text-blue! disabled:opacity-35"
    >
      {children}
    </button>
  );
}

/* Wall time is India time written as text. Do the sums on it as if it were UTC. */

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

function weekday(day: string): string {
  return format(day, { weekday: "short" });
}

function month(day: string): string {
  return format(day, { month: "short" });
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
