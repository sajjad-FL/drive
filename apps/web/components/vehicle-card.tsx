import Image from "next/image";
import Link from "next/link";
import { Icon, type IconName } from "./brand";
import { Tilt3D } from "./tilt-3d";
import {
  compactHours,
  directionsUrl,
  formatPaise,
  fuelLabel,
  hourLines,
  partnerPath,
  vehiclePath,
  type Listing,
} from "../lib/listing";

export function VehicleCard({
  vehicle,
  dates,
  distanceFrom = " from the town centre",
}: {
  vehicle: Listing;
  dates?: string;
  distanceFrom?: string;
}) {
  const kind =
    vehicle.type === "bike"
      ? "Bike"
      : vehicle.type === "scooter"
        ? "Scooty"
        : vehicle.type === "car"
          ? "Car"
          : vehicle.type;
  return (
    <Tilt3D intensity={6}>
      <article className="card-3d relative flex items-center gap-3 rounded-[18px] border border-line bg-white p-3">
        <div className="w-28 shrink-0">
          <VehiclePhoto vehicle={vehicle} compact />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-base font-extrabold">
            <Link
              href={dates ? `${vehiclePath(vehicle)}?${dates}` : vehiclePath(vehicle)}
              className="inline-flex min-h-8 items-center after:absolute after:inset-0 after:content-['']"
            >
              {vehicle.brand} {vehicle.model}
            </Link>
          </h2>
          <p className="flex items-center gap-2 text-xs font-semibold text-muted">
            {kind}
            <Rating count={vehicle.reviewCount} rating={vehicle.rating} />
          </p>
          <p className="text-lg font-extrabold">
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-xs font-medium text-muted"> / day</span>
          </p>
          <p className="truncate text-xs text-muted">
            <Link
              href={partnerPath(vehicle.partner)}
              className="relative z-10 font-bold text-blue"
            >
              {vehicle.partner.shopName}
            </Link>
            {vehicle.distanceKm != null
              ? ` · ${vehicle.distanceKm} km${distanceFrom}`
              : ""}
          </p>
        </div>
        <Icon name="chevron" className="size-5 shrink-0 text-muted" />
      </article>
    </Tilt3D>
  );
}

/** Real rating only. No reviews shows a New badge. */
export function Rating({ count, rating }: { count: number; rating: number | null }) {
  if (count === 0 || rating == null) {
    return (
      <span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
        New
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 font-bold text-navy">
      <span className="text-star">★</span>
      {rating.toFixed(1)}
      <span className="font-medium text-muted">({count})</span>
    </span>
  );
}

export function VehiclePhoto({
  vehicle,
  eager = false,
  compact = false,
}: {
  vehicle: Listing;
  eager?: boolean;
  compact?: boolean;
}) {
  const photo = vehicle.photos[0];
  if (!photo && !compact) {
    const art =
      vehicle.type === "car"
        ? { src: "/art/car-blue.webp", width: 494, height: 270 }
        : vehicle.type === "bike"
          ? { src: "/art/bike-classic.webp", width: 336, height: 224 }
          : { src: "/art/scooter-blue.webp", width: 290, height: 224 };
    return (
      <span className="flex aspect-[3/2] w-full items-center justify-center rounded-2xl bg-white">
        <Image
          src={art.src}
          alt={`${vehicle.brand} ${vehicle.model}`}
          width={art.width}
          height={art.height}
          sizes="(max-width: 32rem) 80vw, 26rem"
          priority={eager}
          className="h-4/5 w-auto object-contain"
        />
      </span>
    );
  }
  if (!photo) {
    return (
      <p
        className={
          compact
            ? "flex h-20 items-center justify-center rounded-xl bg-mist px-2 text-xs text-muted"
            : "flex aspect-[3/2] w-full items-center justify-center rounded-2xl bg-mist px-4 text-base text-muted"
        }
      >
        No photo yet
      </p>
    );
  }
  return (
    <Image
      src={photo.url}
      alt={compact ? "" : `${vehicle.brand} ${vehicle.model}`}
      width={compact ? 224 : 960}
      height={compact ? 160 : 640}
      sizes={compact ? "7rem" : "(max-width: 32rem) 100vw, 32rem"}
      quality={60}
      priority={eager}
      className={
        compact
          ? "h-20 w-28 rounded-xl object-cover"
          : "aspect-[3/2] w-full rounded-2xl object-cover"
      }
    />
  );
}

/** The four prices in one compact row: the day rate stands out. The advance is part of the rent. */
export function PriceList({ vehicle }: { vehicle: Listing }) {
  const cells: { label: string; value: string; note: string; main?: boolean; good?: boolean }[] = [
    { label: "Day", value: formatPaise(vehicle.pricePerDayPaise), note: "24 h", main: true },
    { label: "Half day", value: formatPaise(vehicle.pricePerHalfDayPaise), note: "12 h" },
    { label: "Advance", value: formatPaise(vehicle.depositPaise), note: "Part of rent" },
    { label: "Late", value: formatPaise(vehicle.lateFeePerHourPaise), note: "Per hour" },
  ];
  return (
    <dl className="grid grid-cols-4 divide-x divide-line overflow-hidden rounded-2xl border border-line">
      {cells.map((cell) => (
        <div
          key={cell.label}
          className={`flex min-w-0 flex-col items-center gap-0.5 px-1 py-2.5 text-center ${cell.main ? "bg-sky" : ""}`}
        >
          <dt className="text-[11px] font-semibold text-muted">{cell.label}</dt>
          <dd className={`text-base leading-6 font-extrabold tracking-tight ${cell.main ? "text-blue" : "text-navy"}`}>
            {cell.value}
          </dd>
          <dd className={`text-[10px] font-bold ${cell.good ? "text-ok" : "text-muted"}`}>{cell.note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One line of the terms: an icon, then the text. */
export function TermRow({ icon, tone = "blue", children }: { icon: IconName; tone?: "blue" | "green"; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ${
          tone === "green" ? "bg-ok-soft text-ok" : "bg-sky text-blue"
        }`}
      >
        <Icon name={icon} className="size-3.5" />
      </span>
      <span className="text-[0.9375rem] leading-6 text-navy/85">{children}</span>
    </li>
  );
}

export function HourList({ hours }: { hours: Listing["pickupPoint"]["openingHours"] }) {
  const lines = hourLines(hours);
  if (lines.length === 0) return null;
  return (
    <ul className="text-base leading-7 text-navy/80">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

export function FuelLine({ rule }: { rule: string }) {
  return <p className="text-lg leading-7">{fuelLabel(rule)}</p>;
}

/** Opening hours in a few lines: days with the same times share one line. */
export function ShortHours({ hours }: { hours: Listing["pickupPoint"]["openingHours"] }) {
  const lines = compactHours(hours);
  if (lines.length === 0) return null;
  return (
    <ul className="flex flex-col gap-0.5 text-sm leading-6 text-navy">
      {lines.map((line) => {
        const [days, time] = line.split(" · ");
        return (
          <li key={line} className="flex gap-2">
            <span className="w-20 shrink-0 font-semibold">{days}</span>
            <span className={time === "Closed" ? "text-muted" : ""}>{time}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Where the vehicle is collected: name, address, hours and a directions link. */
export function PickupCard({
  point,
  title = "Pick up from",
}: {
  point: Listing["pickupPoint"];
  title?: string;
}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
          <Icon name="pin" className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-xs font-bold tracking-wide text-muted uppercase">{title}</p>
          <h2 className="text-base font-extrabold text-navy">{point.name}</h2>
          <p className="text-sm leading-6 text-muted">{point.address}</p>
        </div>
      </div>
      <div className="flex flex-col gap-3 rounded-xl bg-mist px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <ShortHours hours={point.openingHours} />
        <a
          href={directionsUrl(point)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-bold text-navy hover:border-sky-line"
        >
          <Icon name="pin" className="size-4 text-blue" />
          Get directions
        </a>
      </div>
    </section>
  );
}

const STEPS: { title: string; text: string; icon: IconName }[] = [
  { title: "Send a request", text: "Free. Nothing to pay in the app.", icon: "chat" },
  { title: "The shop calls you", text: "To confirm and agree the price.", icon: "phone" },
  { title: "Pick up and ride", text: "Pay the shop. Show your licence.", icon: "scooter" },
];

/** The three steps of a booking, so nobody wonders where the payment is. */
export function BookingSteps() {
  return (
    <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5">
      <h2 className="text-lg font-extrabold tracking-tight text-navy">How booking works</h2>
      <ol className="relative flex flex-col gap-5 sm:flex-row sm:gap-3">
        {/* The line that joins the steps: down on phones, across on wider screens. */}
        <span
          aria-hidden="true"
          className="absolute top-5 bottom-5 left-5 w-0.5 -translate-x-1/2 bg-linear-to-b from-blue via-sky-line to-sky-line sm:top-5 sm:right-[16.66%] sm:bottom-auto sm:left-[16.66%] sm:h-0.5 sm:w-auto sm:translate-x-0 sm:-translate-y-1/2 sm:bg-linear-to-r"
        />
        {STEPS.map((step, index) => (
          <li key={step.title} className="relative flex items-start gap-3.5 sm:flex-1 sm:flex-col sm:items-center sm:text-center">
            <span
              className={`relative flex size-10 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${
                index === 0 ? "bg-blue text-white" : "bg-sky text-blue"
              }`}
            >
              <Icon name={step.icon} className="size-[1.1rem]" />
              <span className="absolute -top-1 -right-1 flex size-4.5 items-center justify-center rounded-full bg-navy text-[10px] font-extrabold text-white ring-2 ring-white">
                {index + 1}
              </span>
            </span>
            <span className="flex flex-col gap-0.5 pt-0.5 sm:pt-0">
              <span className="text-[0.9375rem] font-bold text-navy">{step.title}</span>
              <span className="text-[max(0.8125rem,12px)] leading-5 text-muted">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
