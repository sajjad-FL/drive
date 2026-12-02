"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type Props = {
  q: string;
  town: string;
  towns: readonly { slug: string; name: string }[];
  pickup: string;
  return: string;
  type: string;
  sort: string;
  min: string;
  max: string;
  lat: string;
  lng: string;
  cars: boolean;
};

const DAY_MINUTES = 24 * 60;

/** The Find a vehicle card. A plain GET form: works the same without JavaScript. */
export function SearchForm(props: Props) {
  const [pickup, setPickup] = useState(props.pickup);
  const [ret, setReturn] = useState(props.return);
  const [spot, setSpot] = useState(
    props.lat && props.lng ? { lat: props.lat, lng: props.lng } : null,
  );
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");
  const length = tripLength(pickup, ret);
  const days = wholeDays(pickup, ret);

  const types = [
    { value: "", label: "All", icon: <CarIcon /> },
    { value: "scooter", label: "Scooty", icon: <ScooterIcon /> },
    { value: "bike", label: "Bike", icon: <BikeIcon /> },
    ...(props.cars ? [{ value: "car", label: "Car", icon: <CarIcon /> }] : []),
  ];
  const sorts = [
    { value: "nearest", label: "Nearest", icon: <PinIcon /> },
    { value: "price", label: "Lowest price", icon: <TagIcon /> },
    { value: "rating", label: "Rating", icon: <StarIcon /> },
  ];

  function locate() {
    setLocateError("");
    if (!("geolocation" in navigator)) {
      setLocateError("This browser cannot share a location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setSpot({
          lat: position.coords.latitude.toFixed(5),
          lng: position.coords.longitude.toFixed(5),
        });
      },
      () => {
        setLocating(false);
        setLocateError("Location was not shared. Distance stays from the town.");
      },
    );
  }

  function stepDays(change: number) {
    const start = wallMinutes(pickup);
    if (start == null) return;
    const next = Math.max(1, (days ?? 1) + change);
    setReturn(minutesToWall(start + next * DAY_MINUTES));
  }

  return (
    <form
      className="search-card relative z-10 mx-auto grid w-full grid-cols-1 max-w-[1270px] gap-4 rounded-[28px] border border-white bg-white/95 p-4 shadow-[0_24px_60px_-20px_rgba(9,38,91,0.25)] backdrop-blur sm:gap-5 sm:p-8"
      action="/search"
    >
      {props.q ? <input type="hidden" name="q" value={props.q} /> : null}

      <div className="grid grid-cols-[1fr_auto] gap-2 sm:gap-3">
        <TownPicker towns={props.towns} value={props.town} />
        <button
          type="button"
          onClick={spot ? () => setSpot(null) : locate}
          aria-pressed={Boolean(spot)}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border border-sky-line bg-sky/70 px-3 text-[max(0.8125rem,12px)] font-semibold text-blue hover:bg-sky sm:min-h-13 sm:gap-2 sm:px-5 sm:text-[0.9375rem]"
        >
          <LocateIcon />
          {locating ? "Finding you…" : spot ? "Using location" : "Use my location"}
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch overflow-hidden rounded-2xl border border-[#dfe7f5] bg-white shadow-[0_4px_14px_rgba(9,38,91,0.05)]">
        <TripEnd label="Pick-up" name="pickup" value={pickup} onChange={setPickup} />
        <div className="flex items-center sm:gap-1 sm:pr-2 md:pr-5">
          <button
            type="button"
            aria-label="One day shorter"
            disabled={days == null || days <= 1}
            onClick={() => stepDays(-1)}
            className="inline-flex size-6 items-center justify-center rounded-full text-navy hover:bg-mist disabled:opacity-30 min-[400px]:size-7 sm:size-9"
          >
            <ChevronLeftIcon />
          </button>
          <span className="rounded-full bg-navy-deep px-2.5 py-1 text-center text-xs font-semibold whitespace-nowrap text-white sm:min-w-[4.5rem] sm:px-3.5 sm:py-1.5 sm:text-sm">
            {length || "—"}
          </span>
          <button
            type="button"
            aria-label="One day longer"
            disabled={days == null}
            onClick={() => stepDays(1)}
            className="inline-flex size-6 items-center justify-center rounded-full text-navy hover:bg-mist disabled:opacity-30 min-[400px]:size-7 sm:size-9"
          >
            <ChevronRightIcon />
          </button>
        </div>
        <div className="flex border-l border-[#dfe7f5]">
          <TripEnd label="Return" name="return" value={ret} onChange={setReturn} />
        </div>
      </div>

      <ChipGroup
        legend="Vehicle Type"
        name="type"
        options={types}
        value={props.type}
        variant="solid"
      />

      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:gap-0">
        <ChipGroup
          legend="Sort By"
          name="sort"
          options={sorts}
          value={props.sort}
          variant="soft"
        />
        <span aria-hidden="true" className="mx-4 hidden h-10 w-px shrink-0 bg-line xl:block" />
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 sm:items-center xl:contents">
          <fieldset className="grid shrink-0 grid-cols-[auto_auto_auto] items-center gap-2 sm:flex sm:gap-3">
            <legend className="sr-only">Price per day</legend>
            <span
              aria-hidden="true"
              className="col-span-3 text-[0.9375rem] font-semibold whitespace-nowrap text-navy sm:w-28 sm:text-base xl:w-auto"
            >
              Price per day
            </span>
            <PriceInput name="min" label="Minimum a day, rupees" value={props.min} />
            <span aria-hidden="true" className="text-navy/70 sm:hidden">
              –
            </span>
            <PriceInput name="max" label="Maximum a day, rupees" value={props.max} />
          </fieldset>
          <span aria-hidden="true" className="mx-4 hidden h-10 w-px shrink-0 bg-line xl:block" />
          <div className="flex min-h-10 items-center gap-1.5 sm:gap-3 xl:ml-auto">
            <span className="text-blue [&>svg]:size-[1.125rem] sm:[&>svg]:size-[1.375rem]">
              <SendIcon />
            </span>
            <span
              id="near-you"
              className="text-[max(0.8125rem,12px)] font-semibold whitespace-nowrap text-navy sm:text-base"
            >
              Near you
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(spot)}
              aria-labelledby="near-you"
              onClick={spot ? () => setSpot(null) : locate}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors sm:h-8 sm:w-[3.25rem] ${
                spot ? "bg-blue" : "bg-[#cfd8e6]"
              }`}
            >
              <span
                className={`absolute size-5 rounded-full bg-white shadow transition-transform sm:size-6 ${
                  spot ? "translate-x-[1.375rem] sm:translate-x-6" : "translate-x-0.5 sm:translate-x-1"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {spot ? (
        <>
          <input type="hidden" name="lat" value={spot.lat} />
          <input type="hidden" name="lng" value={spot.lng} />
        </>
      ) : null}
      {locateError ? (
        <p className="-mt-2 text-sm text-muted" role="status">
          {locateError}
        </p>
      ) : null}

      <button
        className="inline-flex min-h-12 items-center justify-center gap-3 rounded-2xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-6 text-[1.0625rem] font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:brightness-110 sm:min-h-14 sm:text-lg"
        type="submit"
      >
        <SearchIcon />
        Show Vehicles
        <ArrowIcon />
      </button>
    </form>
  );
}

/** Town dropdown: the browser's own list cannot be styled, so this draws one to match the card. */
function TownPicker({ towns, value }: { towns: Props["towns"]; value: string }) {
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
        className={`flex min-h-11 w-full items-center gap-2 rounded-[14px] border bg-white px-3 text-left text-[0.9375rem] font-bold text-navy sm:min-h-13 sm:gap-3 sm:px-4 sm:text-[1.0625rem] ${
          open ? "border-blue ring-4 ring-blue/10" : "border-[#dfe7f5] hover:border-[#9fc0fb]"
        }`}
      >
        <span className="shrink-0 text-blue">
          <PinFilledIcon />
        </span>
        <span className="min-w-0 flex-1 truncate">{town?.name ?? "Choose a town"}</span>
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
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const shown = readWall(value);
  return (
    <label
      className="relative flex min-h-[4.5rem] min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-2.5 hover:bg-mist/60 sm:min-h-[5.25rem] sm:gap-3 sm:px-4 sm:py-3 md:gap-4 md:px-7"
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
      <span className="hidden text-blue min-[440px]:inline [&>svg]:size-6 sm:[&>svg]:size-[1.875rem]">
        <CalendarIcon />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-xs font-medium text-navy sm:text-sm">{label}</span>
        <span className="text-[max(0.8125rem,12px)] font-bold whitespace-nowrap text-navy min-[400px]:text-sm sm:text-lg md:text-xl">
          {shown?.day ?? "Choose a date"}
        </span>
        <span className="text-[max(0.8125rem,12px)] text-navy/80 sm:text-[0.9375rem]">{shown?.time ?? "and a time"}</span>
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

function ChipGroup({
  legend,
  name,
  options,
  value,
  variant,
}: {
  legend: string;
  name: string;
  options: { value: string; label: string; icon: ReactNode }[];
  value: string;
  variant: "solid" | "soft";
}) {
  const picked = options.some((option) => option.value === value)
    ? value
    : (options[0]?.value ?? "");
  const chip =
    variant === "solid"
      ? "min-h-10 gap-1 px-2.5 text-[max(0.8125rem,12px)] sm:min-h-12 sm:min-w-[7rem] sm:gap-2.5 sm:px-5 xl:min-w-[8.5rem] sm:text-[0.9375rem] has-checked:border-blue has-checked:bg-blue has-checked:text-white has-checked:shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)]"
      : "min-h-10 gap-1 px-2.5 text-[max(0.8125rem,12px)] sm:min-h-11 sm:gap-2 sm:px-5 sm:text-[0.9375rem] has-checked:border-[#9fc0fb] has-checked:bg-sky has-checked:text-blue";
  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3">
      <legend className="sr-only">{legend}</legend>
      <span aria-hidden="true" className="w-28 shrink-0 text-[0.9375rem] font-semibold text-navy sm:text-base">
        {legend}
      </span>
      <div className="flex min-w-0 flex-wrap gap-1.5 sm:gap-2 xl:flex-nowrap xl:gap-3">
        {options.map((option) => (
          <label
            key={option.value}
            className={`group inline-flex cursor-pointer items-center justify-center rounded-full border border-[#dfe7f5] bg-white font-semibold text-navy shadow-[0_2px_8px_rgba(9,38,91,0.05)] hover:border-sky-line has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue ${chip}`}
          >
            <input
              className="peer sr-only"
              type="radio"
              name={name}
              value={option.value}
              defaultChecked={option.value === picked}
            />
            <span className="[&>svg]:size-4 sm:[&>svg]:size-5">{option.icon}</span>
            {option.label}
            {variant === "solid" ? (
              <span className="hidden size-6 items-center justify-center rounded-full bg-white text-blue sm:peer-checked:inline-flex">
                <CheckIcon />
              </span>
            ) : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PriceInput({
  name,
  label,
  value,
}: {
  name: string;
  label: string;
  value: string;
}) {
  return (
    <label className="relative block w-[4.5rem] shrink-0 sm:w-24 md:w-[7.5rem] xl:w-24">
      <span className="sr-only">{label}</span>
      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-navy sm:left-3.5 sm:text-[0.9375rem]">
        ₹
      </span>
      <input
        className="price-box"
        name={name}
        inputMode="decimal"
        defaultValue={value}
        placeholder={name === "min" ? "Min" : "Max"}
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
  <Icon size={24}>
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
  <Icon size={24}>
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
const ScooterIcon = () => (
  <Icon size={22}>
    <circle cx="6" cy="17.5" r="2.5" />
    <circle cx="18" cy="17.5" r="2.5" />
    <path d="M8.5 17.5h6.5l-2-8h3l2.5 8M12 9.5h4M14 6h2.5" />
  </Icon>
);
const BikeIcon = () => (
  <Icon size={24}>
    <circle cx="5.5" cy="16" r="3.5" />
    <circle cx="18.5" cy="16" r="3.5" />
    <path d="M9 16h4l3-6h-5l-2 6M14 6h3l1.5 4M7 10h4" />
  </Icon>
);
const CarIcon = () => (
  <Icon size={22}>
    <path d="M5 16v-4l2-5h10l2 5v4" />
    <path d="M3.5 16h17v2.5h-17zM5 12h14" />
    <circle cx="7.5" cy="14" r=".6" />
    <circle cx="16.5" cy="14" r=".6" />
  </Icon>
);
const PinIcon = () => (
  <Icon>
    <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
    <circle cx="12" cy="10" r="2.2" />
  </Icon>
);
const PinFilledIcon = () => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 2a7.5 7.5 0 0 0-7.5 7.5C4.5 15.2 12 22 12 22s7.5-6.8 7.5-12.5A7.5 7.5 0 0 0 12 2Zm0 10.3a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6Z" />
  </svg>
);
const TagIcon = () => (
  <Icon>
    <path d="M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z" />
    <circle cx="8" cy="8" r="1.4" />
  </Icon>
);
const StarIcon = () => (
  <Icon>
    <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 3 1-6.2L3 9.7l6.2-.9z" />
  </Icon>
);
const LocateIcon = () => (
  <Icon size={22}>
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="7.5" />
    <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22" />
  </Icon>
);
const SendIcon = () => (
  <Icon size={22}>
    <path d="M21 3 3 10.5l7.5 3L14 21z" />
    <path d="m10.5 13.5 4-4" />
  </Icon>
);
