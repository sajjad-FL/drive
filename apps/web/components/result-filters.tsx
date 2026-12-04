"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { KM_MAX, KM_MIN, PRICE_MAX, PRICE_STEP } from "../lib/search-limits";
import { startProgress } from "./nav-progress";
import { inRange, useRange } from "./result-range";
import { OPEN_DATES, OPEN_FILTERS } from "./results-bar";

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
};

type Change = Record<string, string | null>;

function useGo(params: string) {
  const router = useRouter();
  return (change: Change) => {
    startProgress();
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
      className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[22px] [scrollbar-width:none] border border-line bg-white p-5 lg:block"
    >
      <PanelHead clearHref={props.clearHref} />
      <Group label="Show">
        <TypeList types={props.types} />
      </Group>
      <PriceRange {...props} />
      <DistanceRange {...props} />
    </aside>
  );
}

/**
 * Smaller screens: the count, how the list is sorted, and tags for the filters that are on.
 * The filter button in the top bar opens the sheet with sort, price and distance.
 */
export function FilterSheet({
  heading,
  distances,
  km: savedKm,
  unavailable,
  tags,
  noun,
  tabs,
  ...props
}: FilterState & {
  /** The type and Dealers tabs, for tablets, which have no phone top bar. */
  tabs: { label: string; href: string; on: boolean }[];
  heading: ReactNode;
  /** Each result's distance, to count what the sheet will show. */
  distances: (number | undefined)[];
  /** The distance in the address, before any drag. */
  km: number;
  /** The search failed: no sort note and no tags. */
  unavailable: boolean;
  /** One per filter that is on, each with a link that takes it off. */
  tags: { label: string; href: string }[];
  /** What the list shows, for the count on the button. */
  noun: "vehicle" | "dealer";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { km } = useRange();
  const sort = props.sorts.find((row) => row.on) ?? props.sorts[0];
  const close = () => dialog.current?.close();
  const count = distances.filter((distance) => inRange(distance, km)).length;
  const active = (props.min || props.max ? 1 : 0) + (savedKm < KM_MAX ? 1 : 0);

  useEffect(() => {
    const open = () => dialog.current?.showModal();
    window.addEventListener(OPEN_FILTERS, open);
    return () => window.removeEventListener(OPEN_FILTERS, open);
  }, []);

  return (
    <div className="lg:hidden">
      <div className="mb-3 hidden items-center gap-2 md:flex">
        <nav aria-label="Show" className="flex flex-1 flex-wrap gap-2">
          {tabs.map((tab) => (
            <Link
              key={tab.label}
              href={tab.href}
              scroll={false}
              aria-current={tab.on ? "true" : undefined}
              className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm font-semibold ${
                tab.on
                  ? "border-blue bg-blue text-white"
                  : "border-line bg-white text-navy"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          className="relative inline-flex min-h-10 items-center gap-2 rounded-full bg-navy px-4 text-sm font-bold text-white"
        >
          <Glyph className="size-4">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </Glyph>
          Filter
          {active > 0 ? (
            <span className="flex size-5 items-center justify-center rounded-full bg-[#5fb0ff] text-[11px] font-extrabold text-navy">
              {active}
            </span>
          ) : null}
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight text-navy">{heading}</h2>
        {unavailable ? null : (
          <span className="shrink-0 text-[max(0.8125rem,12px)] font-semibold text-muted">
            {sort?.label} first
          </span>
        )}
      </div>
      {!unavailable && tags.length > 0 ? (
        <ul aria-label="Filters on" className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag.label}>
              <Link
                href={tag.href}
                scroll={false}
                aria-label={`Remove ${tag.label}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky py-1 pr-1.5 pl-3 text-[0.8125rem] font-bold text-blue"
              >
                {tag.label}
                <span className="flex size-6 items-center justify-center rounded-full bg-white">
                  <Glyph className="size-3.5">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </Glyph>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <dialog
        ref={dialog}
        aria-label="Filter"
        // A press on the backdrop lands on the dialog itself.
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-lg overflow-hidden rounded-t-[26px] bg-white text-navy backdrop:bg-navy/55"
      >
        <div className="flex max-h-[88dvh] flex-col">
          <div className="shrink-0 border-b border-line px-4 pt-2.5 pb-3">
            <span
              aria-hidden="true"
              className="mx-auto mb-2.5 block h-1.5 w-11 rounded-full bg-line"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="-ml-2 inline-flex size-11 items-center justify-center rounded-xl text-muted active:bg-mist"
              >
                <Glyph className="size-5">
                  <path d="M6 6l12 12M18 6 6 18" />
                </Glyph>
              </button>
              <p className="flex-1 text-lg font-extrabold tracking-tight">Filter</p>
              {active > 0 ? (
                <Link
                  href={props.clearHref}
                  scroll={false}
                  className="inline-flex min-h-11 items-center text-sm font-bold text-blue"
                >
                  Clear all
                </Link>
              ) : null}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5">
            <Group label="Sort by">
              <div className="grid grid-cols-3 gap-2">
                {props.sorts.map((row) => (
                  <Link
                    key={row.label}
                    href={row.href}
                    scroll={false}
                    aria-current={row.on ? "true" : undefined}
                    className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] px-1 text-center text-[0.8125rem] font-bold ${
                      row.on ? "border-blue bg-sky text-blue" : "border-line text-navy"
                    }`}
                  >
                    <SortGlyph label={row.label} />
                    {row.label}
                  </Link>
                ))}
              </div>
            </Group>
            <PriceRange {...props} />
            <DistanceRange {...props} />
          </div>
          <div className="shrink-0 border-t border-line bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={close}
              className="inline-flex min-h-13 w-full items-center justify-center rounded-2xl bg-blue px-5 text-base font-bold text-white"
            >
              {count === 0
                ? `No ${noun}s match`
                : `Show ${count} ${count === 1 ? noun : `${noun}s`}`}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function SortGlyph({ label }: { label: string }) {
  return (
    <Glyph className="size-5">
      {label === "Lowest price" ? (
        <path d="M6 4h12M6 9h12M9 4c5.5 0 5.5 10 0 10H6l8.5 7" />
      ) : label === "Top rated" ? (
        <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
      ) : (
        <>
          <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
          <circle cx="12" cy="10" r="2.2" />
        </>
      )}
    </Glyph>
  );
}

/** Opens the pick-up date on wide screens, and the date sheet on phones. */
export function ChangeDates({
  className = "inline-flex min-h-11 shrink-0 items-center text-sm font-bold text-blue hover:underline",
}: {
  className?: string;
}) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (!window.matchMedia("(min-width: 48rem)").matches) {
          window.dispatchEvent(new Event(OPEN_DATES));
          return;
        }
        const input = document.querySelector<HTMLInputElement>(
          '#trip input[name="pickup"]',
        );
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
              ) : row.label === "Dealers" ? (
                <Glyph className="size-5">
                  <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-4.5h4V20" />
                </Glyph>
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
  value >= PRICE_MAX
    ? `₹${PRICE_MAX.toLocaleString("en-IN")}+`
    : `₹${value.toLocaleString("en-IN")}`;

function PriceRange({ params, min, max }: FilterState) {
  const go = useGo(params);
  const from = clamp(Number(min) || 0, 0, PRICE_MAX - PRICE_STEP);
  const to = max
    ? clamp(Number(max) || PRICE_MAX, from + PRICE_STEP, PRICE_MAX)
    : PRICE_MAX;
  const [[low, high], setRange] = useSynced<[number, number]>(
    [from, to],
    `${from}-${to}`,
  );
  const commit = () =>
    go({
      min: low > 0 ? String(low) : null,
      max: high < PRICE_MAX ? String(high) : null,
    });
  return (
    <Group label="Price per day">
      <p className="text-[0.9375rem] font-extrabold">
        {low === 0 && high >= PRICE_MAX
          ? "Any price"
          : `${rupees(low)} – ${rupees(high)}`}
      </p>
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

function DistanceRange({ params }: FilterState) {
  const router = useRouter();
  const { km, setKm } = useRange();
  const label = km >= KM_MAX ? "Any distance" : `Within ${km} km`;
  return (
    <Group label="Distance from the town">
      <p className="text-[0.9375rem] font-extrabold">{label}</p>
      <Track from={0} to={(km - KM_MIN) / (KM_MAX - KM_MIN)}>
        <Thumb
          label="Distance"
          text={label}
          min={KM_MIN}
          max={KM_MAX}
          step={1}
          value={km}
          onInput={setKm}
          // The list has already changed: this only puts the distance in the address.
          onCommit={() => {
            const next = new URLSearchParams(params);
            if (km < KM_MAX) next.set("km", String(km));
            else next.delete("km");
            router.replace(`/search?${next}`, { scroll: false });
          }}
        />
      </Track>
      <Ends left={`${KM_MIN} km`} right="Any" />
    </Group>
  );
}

function Track({
  from,
  to,
  children,
}: {
  from: number;
  to: number;
  children: ReactNode;
}) {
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
