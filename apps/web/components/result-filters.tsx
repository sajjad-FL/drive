"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { KM_MAX, KM_MIN, PRICE_MAX, PRICE_STEP } from "../lib/search-limits";

/** A filter that is a link: it keeps the rest of the search as it is. */
export type FilterLink = { label: string; href: string; on: boolean; art?: string };

export type FilterState = {
  /** The current search, as a query string. */
  params: string;
  clearHref: string;
  types: FilterLink[];
  sorts: FilterLink[];
  q: string;
  min: string;
  max: string;
  km: string;
  near: boolean;
};

type Change = Record<string, string | null>;

function useGo(params: string) {
  const router = useRouter();
  return (change: Change) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(change)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(`/search?${next}`, { scroll: false });
  };
}

/** Wide screens: every filter in one panel beside the list. */
export function FilterPanel(props: FilterState) {
  return (
    <aside
      aria-label="Filters"
      className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[22px] border border-line bg-white p-5 lg:block"
    >
      <PanelHead clearHref={props.clearHref} />
      <Group label="Vehicle type">
        <TypeList types={props.types} />
      </Group>
      <PriceRange {...props} />
      <DistanceRange {...props} />
      <NearYou {...props} />
    </aside>
  );
}

/** Smaller screens: the count, the sort, and a Filters button that opens a sheet. */
export function FilterSheet({ heading, ...props }: FilterState & { heading: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const go = useGo(props.params);
  const sort = props.sorts.find((row) => row.on) ?? props.sorts[0];
  const open = () => dialog.current?.showModal();
  return (
    <div className="lg:hidden">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight text-navy">{heading}</h2>
        <button
          type="button"
          onClick={open}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-blue"
        >
          {sort?.label}
          <Glyph className="size-4">
            <path d="m6 9 6 6 6-6" />
          </Glyph>
        </button>
      </div>
      <button
        type="button"
        onClick={open}
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-20 inline-flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full! bg-navy px-6 text-[0.9375rem] font-bold text-white shadow-[0_10px_24px_rgba(9,20,50,0.35)] md:bottom-6"
      >
        <Glyph className="size-5">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
        </Glyph>
        Filters
      </button>
      <dialog
        ref={dialog}
        aria-label="Filters"
        // A press on the backdrop lands on the dialog itself.
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[26px] bg-white text-navy backdrop:bg-navy/55"
      >
        <form
          className="px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          onSubmit={(event) => {
            event.preventDefault();
            const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
            if (q !== props.q) go({ q: q || null });
            dialog.current?.close();
          }}
        >
          <span aria-hidden="true" className="mx-auto mb-4 block h-1.5 w-11 rounded-full bg-line" />
          <PanelHead clearHref={props.clearHref} />
          <div className="max-md:hidden">
            <Group label="Vehicle type">
              <TypeList types={props.types} />
            </Group>
          </div>
          <Group label="Sort by">
            <div className="flex flex-wrap gap-2">
              {props.sorts.map((row) => (
                <Link
                  key={row.label}
                  href={row.href}
                  scroll={false}
                  aria-current={row.on ? "true" : undefined}
                  className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${
                    row.on ? "border-[#9fc0fb] bg-sky text-blue" : "border-[#dfe7f5] text-navy"
                  }`}
                >
                  {row.label}
                </Link>
              ))}
            </div>
          </Group>
          <PriceRange {...props} />
          <DistanceRange {...props} />
          <Group label="Vehicle or dealer">
            <input
              key={props.q}
              name="q"
              type="search"
              aria-label="Search by vehicle or dealer"
              defaultValue={props.q}
              placeholder="Search by name"
              className="w-full"
            />
          </Group>
          <NearYou {...props} />
          <button
            type="submit"
            className="mt-5 inline-flex min-h-13 w-full items-center justify-center bg-blue px-5 text-base font-bold text-white"
          >
            Show vehicles
          </button>
        </form>
      </dialog>
    </div>
  );
}

/** Opens the pick-up date on wide screens, and the search fields on phones. */
export function ChangeDates({ editHref }: { editHref: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="inline-flex min-h-11 shrink-0 items-center text-sm font-bold text-blue hover:underline"
      onClick={() => {
        if (!window.matchMedia("(min-width: 48rem)").matches) {
          router.push(editHref);
          return;
        }
        const input = document.querySelector<HTMLInputElement>('#trip input[name="pickup"]');
        input?.focus();
        try {
          input?.showPicker();
        } catch {
          // Older browsers open the picker on focus.
        }
      }}
    >
      Change dates
    </button>
  );
}

function PanelHead({ clearHref }: { clearHref: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-lg font-extrabold tracking-tight">Filters</p>
      <Link
        href={clearHref}
        scroll={false}
        className="inline-flex min-h-9 items-center text-sm font-bold text-blue hover:underline"
      >
        Clear all
      </Link>
    </div>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-[max(0.8125rem,12px)] font-bold text-muted">{label}</p>
      {children}
    </div>
  );
}

function TypeList({ types }: { types: FilterLink[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {types.map((row) => (
        <li key={row.label}>
          <Link
            href={row.href}
            scroll={false}
            aria-current={row.on ? "true" : undefined}
            className={`flex min-h-12 items-center gap-3 rounded-[14px] px-2.5 text-[0.9375rem] font-semibold ${
              row.on ? "bg-sky text-blue" : "text-navy hover:bg-mist"
            }`}
          >
            <span className="flex h-9 w-11 shrink-0 items-center justify-center text-blue">
              {row.art ? (
                <Image
                  src={row.art}
                  alt=""
                  width={88}
                  height={72}
                  sizes="3rem"
                  className="h-full w-full object-contain mix-blend-multiply"
                />
              ) : (
                <Glyph className="size-5">
                  <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
                </Glyph>
              )}
            </span>
            <span className="flex-1">{row.label}</span>
            <span
              aria-hidden="true"
              className={`size-[1.125rem] shrink-0 rounded-full bg-white ${
                row.on ? "border-[5px] border-blue" : "border-2 border-[#cbd5e1]"
              }`}
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const rupees = (value: number) =>
  value >= PRICE_MAX ? `₹${PRICE_MAX.toLocaleString("en-IN")}+` : `₹${value.toLocaleString("en-IN")}`;

function PriceRange({ params, min, max }: FilterState) {
  const go = useGo(params);
  const from = clamp(Number(min) || 0, 0, PRICE_MAX - PRICE_STEP);
  const to = max ? clamp(Number(max) || PRICE_MAX, from + PRICE_STEP, PRICE_MAX) : PRICE_MAX;
  const [[low, high], setRange] = useSynced<[number, number]>([from, to], `${from}-${to}`);
  const commit = () =>
    go({ min: low > 0 ? String(low) : null, max: high < PRICE_MAX ? String(high) : null });
  return (
    <Group label="Price per day">
      <div className="flex justify-between text-[0.9375rem] font-extrabold">
        <span>{rupees(low)}</span>
        <span>{rupees(high)}</span>
      </div>
      <Track from={low / PRICE_MAX} to={high / PRICE_MAX}>
        <Thumb
          label="Minimum price per day"
          text={rupees(low)}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={low}
          // Near the right end both handles can meet: keep the minimum one reachable.
          front={low > PRICE_MAX / 2}
          onInput={(value) => setRange([Math.min(value, high - PRICE_STEP), high])}
          onCommit={commit}
        />
        <Thumb
          label="Maximum price per day"
          text={rupees(high)}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={high}
          onInput={(value) => setRange([low, Math.max(value, low + PRICE_STEP)])}
          onCommit={commit}
        />
      </Track>
      <Ends left="₹0" right={`₹${PRICE_MAX.toLocaleString("en-IN")}+`} />
    </Group>
  );
}

function DistanceRange({ params, km, near }: FilterState) {
  const go = useGo(params);
  const start = km ? clamp(Number(km) || KM_MAX, KM_MIN, KM_MAX) : KM_MAX;
  const [value, setValue] = useSynced(start, String(start));
  const label = value >= KM_MAX ? "Any distance" : `Within ${value} km`;
  return (
    <Group label={near ? "Distance from you" : "Distance from the town"}>
      <p className="text-[0.9375rem] font-extrabold">{label}</p>
      <Track from={0} to={(value - KM_MIN) / (KM_MAX - KM_MIN)}>
        <Thumb
          label="Distance"
          text={label}
          min={KM_MIN}
          max={KM_MAX}
          step={1}
          value={value}
          onInput={setValue}
          onCommit={() => go({ km: value < KM_MAX ? String(value) : null })}
        />
      </Track>
      <Ends left={`${KM_MIN} km`} right="Any" />
    </Group>
  );
}

function Track({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  return (
    <div className="range-track">
      <span aria-hidden="true" className="range-line">
        <span style={{ left: `${from * 100}%`, right: `${(1 - to) * 100}%` }} />
      </span>
      {children}
    </div>
  );
}

function Thumb({
  label,
  text,
  min = 0,
  max,
  step,
  value,
  front = false,
  onInput,
  onCommit,
}: {
  label: string;
  text: string;
  min?: number;
  max: number;
  step: number;
  value: number;
  front?: boolean;
  onInput: (value: number) => void;
  onCommit: () => void;
}) {
  const node = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  useEffect(() => {
    commit.current = onCommit;
  });
  // React's onChange runs while dragging. The browser's own change event is the release.
  useEffect(() => {
    const input = node.current;
    if (!input) return;
    const done = () => commit.current();
    input.addEventListener("change", done);
    return () => input.removeEventListener("change", done);
  }, []);
  return (
    <input
      ref={node}
      type="range"
      aria-label={label}
      aria-valuetext={text}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onInput(Number(event.target.value))}
      className={front ? "z-10" : undefined}
    />
  );
}

function Ends({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex justify-between text-xs text-muted">
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

function NearYou({ params, near }: FilterState) {
  const go = useGo(params);
  const id = useId();
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  function locate() {
    setError("");
    if (!("geolocation" in navigator)) {
      setError("This browser cannot share a location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        go({
          lat: position.coords.latitude.toFixed(5),
          lng: position.coords.longitude.toFixed(5),
        });
      },
      () => {
        setLocating(false);
        setError("Location was not shared. Distance stays from the town.");
      },
    );
  }

  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-start gap-2.5">
          <Glyph className="mt-0.5 size-5 shrink-0 text-blue">
            <circle cx="12" cy="12" r="6" />
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
          </Glyph>
          <span className="flex flex-col">
            <span id={id} className="text-[0.9375rem] font-bold">
              Near you
            </span>
            <span className="text-xs text-muted">
              {locating ? "Finding you…" : "Measure from your location"}
            </span>
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={near}
          aria-labelledby={id}
          onClick={() => (near ? go({ lat: null, lng: null }) : locate())}
          className={`relative h-7 w-12 shrink-0 rounded-full! ${near ? "bg-[#0755e8]" : "bg-[#cbd5e1]"}`}
        >
          <span
            className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${
              near ? "translate-x-5" : ""
            }`}
          />
        </button>
      </div>
      {error ? (
        <p className="mt-2 text-sm text-muted" role="status">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Local while dragging; follows the search whenever the search itself changes. */
function useSynced<T>(value: T, key: string): [T, (next: T) => void] {
  const [local, setLocal] = useState(value);
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setLocal(value);
  }
  return [local, setLocal];
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function Glyph({ children, className }: { children: ReactNode; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
