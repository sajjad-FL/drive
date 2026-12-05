"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { hoursOn, openAtWall, type WeekHour } from "@drivekhom/shared";
import { startProgress } from "./nav-progress";

/** Window events, so a button anywhere on the page can open these sheets. */
export const OPEN_FILTERS = "dk:open-filters";
export const OPEN_DATES = "dk:open-dates";

/** Opens the date sheet at one step. A plain OPEN_DATES event opens it at pick-up. */
export function openDates(step: DateStep = "start") {
  window.dispatchEvent(new CustomEvent(OPEN_DATES, { detail: step }));
}

type DateStep = "start" | "end";

export type ResultsTab = { label: string; href: string; on: boolean; dealers?: boolean };

const DAY = 24 * 60;

/**
 * Phones, on the results: back, the name search, and the filter button; the place and the
 * dates under it, each opening its own sheet; then the tabs.
 */
export function PhoneResultsBar({
  q,
  params,
  town,
  towns,
  pickup,
  ret,
  tabs,
  active,
}: {
  q: string;
  /** The current search as a query string. */
  params: string;
  town: { slug: string; name: string };
  towns: readonly { slug: string; name: string }[];
  pickup: string;
  ret: string;
  tabs: ResultsTab[];
  /** How many filters are on, for the dot on the filter button. */
  active: number;
}) {
  const place = useRef<HTMLDialogElement>(null);
  const href = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return `/search?${next}`;
  };
  return (
    <div
      data-app-bar
      className="sticky top-0 z-20 bg-white px-3 pt-2.5 pb-2 shadow-[0_1px_0_#e3e8f0] md:hidden"
    >
      <div className="flex items-center gap-1.5">
        <Link
          href="/"
          aria-label="Back to the home page"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-navy active:bg-mist"
        >
          <Glyph>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </Glyph>
        </Link>
        <SearchBox q={q} href={href} />
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(OPEN_FILTERS))}
          aria-label={active ? `Filter, ${active} on` : "Filter"}
          className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-navy text-white"
        >
          <Glyph>
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
            <circle cx="16" cy="7" r="2" />
            <circle cx="8" cy="17" r="2" />
          </Glyph>
          {active ? (
            <span
              aria-hidden="true"
              className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border-2 border-white bg-[#5fb0ff] text-[11px] font-extrabold text-navy"
            >
              {active}
            </span>
          ) : null}
        </button>
      </div>

      <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-1.5">
        <button
          type="button"
          onClick={() => place.current?.showModal()}
          className="flex min-h-12 items-center gap-2 rounded-[14px] border border-line px-2.5 text-left active:bg-mist"
        >
          <span className="text-blue">
            <Glyph size={16}>
              <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
              <circle cx="12" cy="10" r="2.2" />
            </Glyph>
          </span>
          <span className="flex flex-col">
            <span className="text-[11px] font-semibold text-muted">Where</span>
            <span className="text-[0.8125rem] font-bold text-navy">{town.name}</span>
          </span>
        </button>
        <div className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-[14px] border border-line">
          <button
            type="button"
            onClick={() => openDates("start")}
            aria-label={`Pick-up: ${short(pickup)}. Change`}
            className="flex h-full min-w-0 flex-col justify-center rounded-l-[14px] px-2 text-left active:bg-mist"
          >
            <span className="text-[11px] font-semibold text-muted">Pick-up</span>
            <span className="truncate text-[0.8125rem] font-bold text-navy">
              {short(pickup)}
            </span>
          </button>
          <span className="rounded-full bg-navy px-1.5 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-white">
            {length(pickup, ret) || "—"}
          </span>
          <button
            type="button"
            onClick={() => openDates("end")}
            aria-label={`Return: ${short(ret)}. Change`}
            className="flex h-full min-w-0 flex-col justify-center rounded-r-[14px] px-2 text-right active:bg-mist"
          >
            <span className="text-[11px] font-semibold text-muted">Return</span>
            <span className="truncate text-[0.8125rem] font-bold text-navy">
              {short(ret)}
            </span>
          </button>
        </div>
      </div>

      <nav
        aria-label="Show"
        className="mt-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            scroll={false}
            aria-current={tab.on ? "true" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full! border px-3.5 text-[0.8125rem] font-bold ${
              tab.on ? "border-blue bg-blue text-white" : "border-line bg-white text-navy"
            }`}
          >
            {tab.dealers ? (
              <Glyph size={14}>
                <path d="M4 10h16l-1.5-5h-13zM5 10v10h14V10M10 20v-5h4v5" />
              </Glyph>
            ) : null}
            {tab.label}
          </Link>
        ))}
      </nav>

      <Sheet ref={place} label="Where">
        <div className="flex flex-col gap-2 px-4 pb-5">
          {towns.map((row) => (
            <Link
              key={row.slug}
              href={href({ town: row.slug })}
              onClick={() => place.current?.close()}
              aria-current={row.slug === town.slug ? "true" : undefined}
              className="flex min-h-14 items-center gap-3 rounded-2xl border-[1.5px] border-line px-3 font-bold aria-[current=true]:border-blue aria-[current=true]:bg-sky aria-[current=true]:text-blue"
            >
              <Glyph size={18}>
                <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
                <circle cx="12" cy="10" r="2.2" />
              </Glyph>
              <span className="flex-1">{row.name}</span>
              {row.slug === town.slug ? <span aria-hidden="true">✓</span> : null}
            </Link>
          ))}
          <p className="pt-1 text-[max(0.8125rem,12px)] text-muted">
            More towns appear here as dealers join.
          </p>
        </div>
      </Sheet>
      <DateSheet pickup={pickup} ret={ret} href={href} />
    </div>
  );
}

/** Vehicle or dealer name. The list follows the typing, a moment after it stops. */
function SearchBox({
  q,
  href,
}: {
  q: string;
  href: (change: Record<string, string | null>) => string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(q);
  const [seen, setSeen] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The search changed elsewhere, for example through Clear all.
  if (seen !== q) {
    setSeen(q);
    setValue(q);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const send = (next: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (next.trim() === q) return;
      router.replace(href({ q: next.trim() || null }), { scroll: false });
    }, 350);
  };
  return (
    <form
      role="search"
      className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-[14px] border-[1.5px] border-line bg-mist px-3 focus-within:border-blue focus-within:bg-white"
      onSubmit={(event) => {
        event.preventDefault();
        clearTimeout(timer.current);
        router.replace(href({ q: value.trim() || null }), { scroll: false });
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <span className="text-muted">
        <Glyph size={18}>
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </Glyph>
      </span>
      <input
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          send(event.target.value);
        }}
        placeholder="Vehicle or dealer name"
        aria-label="Search by vehicle or dealer name"
        className="h-full min-w-0 flex-1 border-0! bg-transparent! p-0! text-[0.9375rem] shadow-none! outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear the search"
          onClick={() => {
            setValue("");
            send("");
          }}
          className="inline-flex size-7 items-center justify-center rounded-full text-muted"
        >
          <Glyph size={16}>
            <path d="M6 6l12 12M18 6 6 18" />
          </Glyph>
        </button>
      ) : null}
    </form>
  );
}

/**
 * Pick-up and return, one at a time: the pick-up step has the quick picks, its own
 * calendar and time; the return step has its own calendar and time. With a shop's `hours`,
 * closed days and times outside the hours can't be picked. Opens on the OPEN_DATES event.
 */
export function DateSheet({
  pickup,
  ret,
  href,
  hours = [],
  onApply,
  applyLabel = "Show vehicles for these dates",
}: {
  pickup: string;
  ret: string;
  /** Where applying goes, on the results page. */
  href?: (change: Record<string, string | null>) => string;
  /** The shop's week. Pick-up and return must both fall when it is open. */
  hours?: readonly WeekHour[];
  /** Called with the new dates instead of going to `href`. */
  onApply?: (pickup: string, ret: string) => void;
  applyLabel?: string;
}) {
  const router = useRouter();
  const sheet = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<DateStep>("start");
  const [start, setStart] = useState(pickup);
  const [end, setEnd] = useState(ret);
  const [month, setMonth] = useState(() => monthOf(pickup));

  // The first half-hour slot still ahead. Read when the sheet opens, so it stays current.
  const [earliest, setEarliest] = useState(() => firstSlot());

  useEffect(() => {
    const open = (event: Event) => {
      const asked = (event as CustomEvent<unknown>).detail === "end" ? "end" : "start";
      const first = firstSlot();
      setEarliest(first);
      // A pick-up the URL kept from earlier moves up to the first free slot.
      const from = pickup < first ? first : pickup;
      const to = ret > from ? ret : wall((minutes(from) ?? 0) + DAY);
      setStart(from);
      setEnd(to);
      setStep(asked);
      setMonth(monthOf(asked === "end" ? to : from));
      sheet.current?.showModal();
    };
    window.addEventListener(OPEN_DATES, open);
    return () => window.removeEventListener(OPEN_DATES, open);
  }, [pickup, ret]);

  const today = earliest.slice(0, 10);
  const startDay = start.slice(0, 10);
  const endDay = end.slice(0, 10);
  const closedDay = (day: string) => !hoursOn(day, hours);
  const shut = (value: string) => !openAtWall(value, hours);
  const startPast = start < earliest;
  const startShut = shut(start);
  const endShut = shut(end);
  const startOk = !startPast && !startShut;
  const endOk = end > start;
  const valid = startOk && endOk && !endShut;

  /** The time kept if the shop is open then and it is after `after`; else the first that is. */
  const fit = (day: string, time: string, after: string) => {
    const ok = (slot: string) => `${day}T${slot}` > after && !shut(`${day}T${slot}`);
    if (ok(time)) return `${day}T${time}`;
    const slot = TIMES.find(ok);
    return `${day}T${slot ?? time}`;
  };
  /** A new pick-up keeps the trip the same length when the return would fall before it. */
  const moveStart = (from: string) => {
    const next = from < earliest ? earliest : from;
    setStart(next);
    if (end <= next) {
      const later = wall((minutes(next) ?? 0) + DAY);
      setEnd(fit(later.slice(0, 10), later.slice(11), next));
    }
  };
  const tapStart = (day: string) =>
    // A minute before the first slot, so a slot equal to `earliest` still counts.
    moveStart(fit(day, start.slice(11) || "09:00", wall((minutes(earliest) ?? 0) - 1)));
  const tapEnd = (day: string) => {
    // Same day as the pick-up: the return moves to the first open time after it.
    setEnd(fit(day, end.slice(11) || start.slice(11) || "09:00", start));
  };
  const go = (to: DateStep) => {
    setStep(to);
    setMonth(monthOf(to === "end" ? end : start));
  };
  const quick = (from: string, days: number) => {
    setStart(`${from}T09:00`);
    setEnd(wall((minutes(`${from}T09:00`) ?? 0) + days * DAY));
    setMonth(monthOf(from));
  };
  const apply = () => {
    sheet.current?.close();
    if (onApply) {
      onApply(start, end);
      return;
    }
    if (!href) return;
    startProgress();
    router.push(href({ pickup: start, return: end }), { scroll: false });
  };
  const open = hoursOn((step === "start" ? start : end).slice(0, 10), hours);
  const tomorrow = addDays(todayKolkata(), 1);
  const saturday = nextSaturday(todayKolkata());

  return (
    <Sheet
      ref={sheet}
      label={step === "start" ? "Pick-up date and time" : "Return date and time"}
      footer={
        step === "start" ? (
          <button
            type="button"
            disabled={!startOk}
            onClick={() => go("end")}
            className="inline-flex min-h-13 w-full items-center justify-center rounded-2xl bg-blue px-5 text-base font-bold text-white disabled:opacity-50"
          >
            {startOk
              ? "Next: return date"
              : startPast
                ? "Pick-up time has passed"
                : "The shop is closed at that time"}
          </button>
        ) : (
          <button
            type="button"
            disabled={!valid}
            onClick={apply}
            className="inline-flex min-h-13 w-full items-center justify-center rounded-2xl bg-blue px-5 text-base font-bold text-white disabled:opacity-50"
          >
            {valid
              ? applyLabel
              : startPast
                ? "Pick-up time has passed"
                : startShut
                  ? "The shop is closed at pick-up time"
                  : !endOk
                    ? "Return must be after pick-up"
                    : "The shop is closed at return time"}
          </button>
        )
      }
    >
      <div className="px-4 pb-5">
        {/* Which date is being set. Tap the other to switch. */}
        <div role="tablist" aria-label="Date" className="grid grid-cols-2 gap-1 rounded-2xl bg-mist p-1">
          {(
            [
              { id: "start", label: "Pick-up", value: start },
              { id: "end", label: "Return", value: end },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={step === tab.id}
              onClick={() => go(tab.id)}
              className="flex min-h-12 flex-col justify-center rounded-xl px-3 text-left aria-selected:bg-white aria-selected:shadow-[0_2px_8px_rgba(9,38,91,0.1)]"
            >
              <span className="text-[11px] font-semibold text-muted">{tab.label}</span>
              <span className="text-[0.8125rem] font-bold text-navy">{long(tab.value)}</span>
            </button>
          ))}
        </div>

        {step === "start" ? (
          <>
            <p className="mt-4 mb-2 text-[max(0.8125rem,12px)] font-bold text-muted">
              Quick picks
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Tomorrow · 1 day", from: tomorrow, days: 1 },
                { label: "Weekend · 2 days", from: saturday, days: 2 },
                { label: "A week", from: tomorrow, days: 7 },
              ].map((pick) => {
                const on =
                  start === `${pick.from}T09:00` &&
                  end === wall((minutes(`${pick.from}T09:00`) ?? 0) + pick.days * DAY);
                return (
                  <button
                    key={pick.label}
                    type="button"
                    aria-pressed={on}
                    onClick={() => quick(pick.from, pick.days)}
                    className="inline-flex min-h-10 items-center rounded-full border border-line px-3.5 text-[0.8125rem] font-bold aria-pressed:border-blue aria-pressed:bg-sky aria-pressed:text-blue"
                  >
                    {pick.label}
                  </button>
                );
              })}
            </div>
            <Month
              month={month}
              setMonth={setMonth}
              first={today}
              picked={startDay}
              isClosed={closedDay}
              onTap={tapStart}
            />
            <div className="mt-3">
              <TimeSelect
                label="Pick-up time"
                value={start.slice(11) || "09:00"}
                // Times already gone today, or when the shop is shut, cannot be picked.
                isOff={(time) => `${startDay}T${time}` < earliest || shut(`${startDay}T${time}`)}
                onChange={(time) => moveStart(`${startDay}T${time}`)}
              />
            </div>
          </>
        ) : (
          <>
            <Month
              month={month}
              setMonth={setMonth}
              first={startDay}
              picked={endDay}
              from={startDay}
              isClosed={closedDay}
              onTap={tapEnd}
            />
            <div className="mt-3">
              <TimeSelect
                label="Return time"
                value={end.slice(11) || start.slice(11) || "09:00"}
                isOff={(time) => `${endDay}T${time}` <= start || shut(`${endDay}T${time}`)}
                onChange={(time) => setEnd(`${endDay}T${time}`)}
              />
            </div>
          </>
        )}
        {hours.length > 0 ? (
          <p className="mt-2 px-1 text-[max(0.8125rem,12px)] font-semibold text-muted">
            {open
              ? `Shop open ${clock(open.opens)} – ${clock(open.closes)} that day`
              : "The shop is closed that day"}
          </p>
        ) : null}
        <p className="mt-3 flex items-center justify-between rounded-2xl bg-mist px-3.5 py-3 text-sm">
          <span>
            {long(start)} → {long(end)}
          </span>
          <b className="shrink-0 pl-2">{endOk ? length(start, end) : ""}</b>
        </p>
      </div>
    </Sheet>
  );
}

/** One calendar for one date. `from` marks the pick-up day on the return calendar. */
function Month({
  month,
  setMonth,
  first: today,
  picked,
  from = "",
  isClosed = () => false,
  onTap,
}: {
  month: string;
  setMonth: (month: string) => void;
  /** The first day that can be tapped. */
  first: string;
  picked: string;
  from?: string;
  /** Days the shop is shut: greyed out and crossed through. */
  isClosed?: (day: string) => boolean;
  onTap: (day: string) => void;
}) {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  const first = new Date(Date.UTC(year, mon - 1, 1));
  const days = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  // Weeks start on Monday.
  const lead = (first.getUTCDay() + 6) % 7;
  const title = first.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const canBack = month > today.slice(0, 7);
  const shift = (by: number) => {
    const next = new Date(Date.UTC(year, mon - 1 + by, 1));
    setMonth(next.toISOString().slice(0, 7));
  };
  return (
    <div className="mt-4">
      <div className="mb-1 flex items-center justify-between">
        <p className="font-extrabold">{title}</p>
        <span className="flex gap-1">
          <button
            type="button"
            aria-label="Previous month"
            disabled={!canBack}
            onClick={() => shift(-1)}
            className="inline-flex size-10 items-center justify-center rounded-xl text-navy disabled:opacity-30"
          >
            <Glyph size={18}>
              <path d="m15 6-6 6 6 6" />
            </Glyph>
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => shift(1)}
            className="inline-flex size-10 items-center justify-center rounded-xl text-navy"
          >
            <Glyph size={18}>
              <path d="m9 6 6 6-6 6" />
            </Glyph>
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
          <span
            key={index}
            aria-hidden="true"
            className="py-1.5 text-[11px] font-bold text-muted"
          >
            {day}
          </span>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <span key={`lead-${index}`} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const day = `${month}-${String(index + 1).padStart(2, "0")}`;
          const closed = day >= today && isClosed(day);
          const past = day < today || closed;
          const ends = day === picked;
          const between = from !== "" && day > from && day < picked;
          const pickupDay = from !== "" && day === from && day !== picked;
          return (
            <button
              key={day}
              type="button"
              disabled={past}
              onClick={() => onTap(day)}
              aria-pressed={ends}
              aria-label={`${new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              })}${closed ? ", shop closed" : ""}`}
              className={`h-10 text-sm font-semibold disabled:text-[#cbd5e1] ${closed ? "line-through" : ""} ${
                ends
                  ? "rounded-xl bg-blue font-extrabold text-white"
                  : pickupDay
                    ? "rounded-xl font-extrabold text-blue ring-1 ring-blue ring-inset"
                    : between
                      ? "bg-sky text-blue"
                      : "rounded-xl text-navy"
              }`}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TimeSelect({
  label,
  value,
  disabled = false,
  isOff = () => false,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  /** Times that cannot be picked, shown greyed out. */
  isOff?: (time: string) => boolean;
  onChange: (time: string) => void;
}) {
  return (
    <label className="flex flex-col rounded-2xl border border-line px-3 py-2 has-[select:disabled]:opacity-50">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="border-0! bg-transparent! p-0! text-sm font-bold shadow-none!"
      >
        {TIMES.map((time) => (
          <option key={time} value={time} disabled={isOff(time)}>
            {clock(time)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A bottom sheet: the title and a close button on top, the body scrolls, a footer stays. */
function Sheet({
  ref,
  label,
  children,
  footer,
}: {
  ref: React.Ref<HTMLDialogElement>;
  label: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[92dvh] w-full max-w-lg overflow-hidden rounded-t-[26px] bg-white text-navy backdrop:bg-navy/55"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="shrink-0 px-4 pt-2.5 pb-2">
          <span
            aria-hidden="true"
            className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-line"
          />
          <div className="flex items-center gap-2">
            <p className="flex-1 text-lg font-extrabold tracking-tight">{label}</p>
            <form method="dialog">
              <button
                type="submit"
                aria-label="Close"
                className="-mr-2 inline-flex size-11 items-center justify-center rounded-xl text-muted active:bg-mist"
              >
                <Glyph>
                  <path d="M6 6l12 12M18 6 6 18" />
                </Glyph>
              </button>
            </form>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? (
          <div className="shrink-0 border-t border-line px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}

/** Every half hour from 6 am to 10 pm. */
const TIMES = Array.from({ length: 33 }, (_, index) => {
  const total = 6 * 60 + index * 30;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
});

function minutes(value: string): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!parts) return null;
  const [, y, m, d, h, min] = parts.map(Number) as number[];
  return Date.UTC(y!, m! - 1, d!, h!, min!) / 60_000;
}

function wall(total: number): string {
  return new Date(total * 60_000).toISOString().slice(0, 16);
}

function addDays(day: string, count: number): string {
  return wall((minutes(`${day}T00:00`) ?? 0) + count * DAY).slice(0, 10);
}

function nextSaturday(today: string): string {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  return addDays(today, (6 - weekday + 7) % 7 || 7);
}

function monthOf(value: string): string {
  return /^\d{4}-\d{2}/.exec(value)?.[0] ?? todayKolkata().slice(0, 7);
}

/** Today's date in Guwahati, as "2026-12-04". */
/**
 * The first pick-up slot still ahead in Kolkata: the next half hour, between 6 am and 10 pm.
 * After the last slot of the day, 6 am tomorrow.
 */
function firstSlot(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const day = `${get("year")}-${get("month")}-${get("day")}`;
  const now = Number(get("hour")) * 60 + Number(get("minute"));
  const next = Math.max(6 * 60, Math.floor(now / 30) * 30 + 30);
  if (next > 22 * 60) return `${addDays(day, 1)}T06:00`;
  return `${day}T${String(Math.floor(next / 60)).padStart(2, "0")}:${String(next % 60).padStart(2, "0")}`;
}

function todayKolkata(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
}

function clock(time: string): string {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "5 Dec, 9 AM" */
function short(value: string): string {
  const day = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "Choose";
  const date = new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${date}, ${clock(value.slice(11, 16) || "09:00").replace(":00", "")}`;
}

/** "Sat 5 Dec" */
function long(value: string): string {
  const day = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function length(from: string, to: string): string {
  const a = minutes(from);
  const b = minutes(to);
  if (a == null || b == null || b <= a) return "";
  const hours = Math.round((b - a) / 60);
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return (
    [days ? `${days} day${days === 1 ? "" : "s"}` : "", rest ? `${rest} h` : ""]
      .filter(Boolean)
      .join(" ") || "under 1 h"
  );
}

function Glyph({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
