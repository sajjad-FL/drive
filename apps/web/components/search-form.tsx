"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type Towns = readonly { slug: string; name: string }[];

type Trip = { town: string; towns: Towns; pickup: string; return: string };

const DAY_MINUTES = 24 * 60;

/** Home: only what a search needs. A plain GET form, so it works without JavaScript. */
export function HomeSearch(props: Trip) {
  return (
    <form
      className="search-card relative z-10 rounded-[24px] border border-line bg-white p-3 shadow-[0_24px_60px_-20px_rgba(9,38,91,0.3)] sm:p-3.5"
      action="/search"
    >
      <TripFields {...props} submit="Show vehicles" />
    </form>
  );
}

/** Results: the trip in one bar, with the name search beside it. Filters ride along hidden. */
export function TripSearch({
  q,
  keep,
  ...trip
}: Trip & { q: string; keep: Record<string, string> }) {
  return (
    <form id="trip" className="search-card flex flex-col gap-3 xl:flex-row" action="/search">
      {Object.entries(keep).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <div className="min-w-0 flex-1">
        <TripFields {...trip} submit="Update" pill />
      </div>
      <label className="relative xl:w-64">
        <span className="sr-only">Search by vehicle or dealer</span>
        <span className="pointer-events-none absolute top-1/2 left-4.5 -translate-y-1/2 text-blue">
          <SearchIcon />
        </span>
        <input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Vehicle or dealer"
          className="h-full min-h-12! w-full rounded-full! border-[#dfe7f5]! pl-11! shadow-none!"
        />
      </label>
    </form>
  );
}

/** Where, pick-up and return in one box, with the button that sends the form. */
function TripFields({
  town,
  towns,
  submit,
  pill = false,
  ...trip
}: Trip & { submit: string; pill?: boolean }) {
  const [pickup, setPickup] = useState(trip.pickup);
  const [ret, setReturn] = useState(trip.return);
  const length = tripLength(pickup, ret);
  const days = wholeDays(pickup, ret);

  function stepDays(change: number) {
    const start = wallMinutes(pickup);
    if (start == null) return;
    const next = Math.max(1, (days ?? 1) + change);
    setReturn(minutesToWall(start + next * DAY_MINUTES));
  }

  return (
    <div
      className={`grid grid-cols-2 items-stretch rounded-[18px] border border-[#dfe7f5] bg-white ${
        pill
          ? "lg:rounded-full lg:pl-2 lg:grid-cols-[0.8fr_1.15fr_auto_1.15fr_auto]"
          : "lg:grid-cols-[1fr_1.15fr_auto_1.15fr_auto]"
      }`}
    >
      <div className="col-span-2 border-b border-[#dfe7f5] lg:col-span-1 lg:border-b-0">
        <TownPicker towns={towns} value={town} />
      </div>
      <div className="flex min-w-0 lg:border-l lg:border-[#dfe7f5]">
        <TripEnd label="Pick-up" name="pickup" value={pickup} onChange={setPickup} />
      </div>
      <div className="hidden items-center gap-1 px-1 lg:flex">
        <button
          type="button"
          aria-label="One day shorter"
          disabled={days == null || days <= 1}
          onClick={() => stepDays(-1)}
          className="inline-flex size-8 items-center justify-center rounded-full text-navy hover:bg-mist disabled:opacity-30"
        >
          <ChevronLeftIcon />
        </button>
        <span className="min-w-[4.25rem] rounded-full bg-navy-deep px-3 py-1.5 text-center text-sm font-semibold whitespace-nowrap text-white">
          {length || "—"}
        </span>
        <button
          type="button"
          aria-label="One day longer"
          disabled={days == null}
          onClick={() => stepDays(1)}
          className="inline-flex size-8 items-center justify-center rounded-full text-navy hover:bg-mist disabled:opacity-30"
        >
          <ChevronRightIcon />
        </button>
      </div>
      <div className="flex min-w-0 border-l border-[#dfe7f5] lg:border-l-0">
        <TripEnd label="Return" note={length} name="return" value={ret} onChange={setReturn} />
      </div>
      <button
        type="submit"
        className={`col-span-2 m-2 inline-flex min-h-12 items-center justify-center gap-2.5 rounded-[14px] ${pill ? "lg:rounded-full" : ""} bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-6 text-base font-bold whitespace-nowrap text-white hover:brightness-110 lg:col-span-1`}
      >
        {submit}
        <ArrowIcon />
      </button>
    </div>
  );
}

/** Town dropdown: the browser's own list cannot be styled, so this draws one to match the card. */
function TownPicker({ towns, value }: { towns: Towns; value: string }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const index = Math.max(0, towns.findIndex((town) => town.slug === picked));
  const town = towns[index];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function show() {
    setActive(index);
    setOpen(true);
  }

  function choose(position: number) {
    const next = towns[position];
    if (next) setPicked(next.slug);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = towns.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      if (open) setActive(moves[event.key]!);
      else show();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open) choose(active);
      else show();
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={root} className="relative min-w-0">
      <input type="hidden" name="town" value={town?.slug ?? ""} />
      <button
        type="button"
        role="combobox"
        aria-label="Town"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={`flex min-h-16 w-full items-center gap-3 rounded-[17px] px-4 text-left hover:bg-mist/60 ${
          open ? "ring-4 ring-blue/10" : ""
        }`}
      >
        <span className="shrink-0 text-blue">
          <PinFilledIcon />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-semibold text-muted">Where</span>
          <span className="truncate text-[0.9375rem] font-bold text-navy">
            {town?.name ?? "Choose a town"}
          </span>
        </span>
        <span className={`shrink-0 ${open ? "rotate-180" : ""}`}>
          <ChevronDownIcon />
        </span>
      </button>
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="Town"
        hidden={!open}
        className="absolute top-full right-0 left-0 z-30 mt-2 max-h-64 overflow-y-auto rounded-2xl border border-[#dfe7f5] bg-white p-1.5 shadow-[0_16px_40px_rgba(9,38,91,0.16)]"
      >
        {towns.map((option, position) => (
          <li
            key={option.slug}
            id={`${id}-${position}`}
            role="option"
            aria-selected={position === index}
            onPointerEnter={() => setActive(position)}
            // Keep focus on the button, so its blur does not close the list before the click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(position)}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 text-[0.9375rem] font-semibold ${
              position === index ? "text-blue" : "text-navy"
            } ${position === active ? "bg-sky" : ""}`}
          >
            <span className="truncate">{option.name}</span>
            {position === index ? (
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-blue text-white">
                <CheckIcon />
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TripEnd({
  label,
  note = "",
  name,
  value,
  onChange,
}: {
  label: string;
  /** Phones have no day stepper, so the length shows beside the label. */
  note?: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const shown = readWall(value);
  return (
    <label
      className="relative flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[17px] px-3 py-2 hover:bg-mist/60 sm:gap-3 sm:px-4"
      onClick={(event) => {
        event.preventDefault();
        const node = input.current;
        if (!node) return;
        node.focus();
        try {
          node.showPicker();
        } catch {
          // Older browsers open the picker on focus.
        }
      }}
    >
      <span className="shrink-0 text-blue [&>svg]:size-6">
        <CalendarIcon />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-semibold whitespace-nowrap text-muted">
          {label}
          {note ? <span className="lg:hidden"> · {note}</span> : null}
        </span>
        <span className="flex items-baseline gap-x-1.5 text-[0.9375rem] font-bold whitespace-nowrap text-navy max-lg:flex-col">
          {shown?.day ?? "Choose a date"}
          <span className="text-[max(0.8125rem,12px)] font-medium text-muted">
            {shown?.time ?? "and a time"}
          </span>
        </span>
      </span>
      <input
        ref={input}
        className="trip-input"
        type="datetime-local"
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        required
      />
    </label>
  );
}

/** "2026-11-30T09:00" (Kolkata wall time) → "Mon, 30 Nov" and "09:00 AM". */
function readWall(value: string): { day: string; time: string } | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!parts) return null;
  const [, year, month, day, hour, minute] = parts;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekday = date.toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
  const dayMonth = date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const h = Number(hour);
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return {
    day: `${weekday}, ${dayMonth}`,
    time: `${String(twelve).padStart(2, "0")}:${minute} ${h < 12 ? "AM" : "PM"}`,
  };
}

function wallMinutes(value: string): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!parts) return null;
  const [, year, month, day, hour, minute] = parts.map(Number) as number[];
  return Date.UTC(year!, month! - 1, day!, hour!, minute!) / 60_000;
}

function minutesToWall(minutes: number): string {
  const date = new Date(minutes * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}T${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function wholeDays(pickup: string, ret: string): number | null {
  const start = wallMinutes(pickup);
  const end = wallMinutes(ret);
  if (start == null || end == null || end <= start) return null;
  return Math.max(1, Math.round((end - start) / DAY_MINUTES));
}

function tripLength(pickup: string, ret: string): string {
  const start = wallMinutes(pickup);
  const end = wallMinutes(ret);
  if (start == null || end == null || end <= start) return "";
  const hours = Math.round((end - start) / 60);
  const dayCount = Math.floor(hours / 24);
  const rest = hours % 24;
  const dayText = dayCount ? `${dayCount} day${dayCount === 1 ? "" : "s"}` : "";
  const hourText = rest ? `${rest} h` : "";
  return [dayText, hourText].filter(Boolean).join(" ") || "under 1 h";
}

function Icon({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const SearchIcon = () => (
  <Icon size={18}>
    <circle cx="10.8" cy="10.8" r="6.8" />
    <path d="m16 16 5 5" />
  </Icon>
);
const CalendarIcon = () => (
  <Icon size={30}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01" />
  </Icon>
);
const ArrowIcon = () => (
  <Icon size={20}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);
const ChevronDownIcon = () => (
  <Icon>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
const ChevronLeftIcon = () => (
  <Icon>
    <path d="m15 6-6 6 6 6" />
  </Icon>
);
const ChevronRightIcon = () => (
  <Icon>
    <path d="m9 6 6 6-6 6" />
  </Icon>
);
const CheckIcon = () => (
  <Icon size={14}>
    <path d="m5 12 5 5L20 7" />
  </Icon>
);
const PinFilledIcon = () => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.5 15.2 12 22 12 22s7.5-6.8 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 10.3a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6Z" />
  </svg>
);
