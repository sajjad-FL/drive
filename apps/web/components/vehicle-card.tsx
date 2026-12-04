import Image from "next/image";
import Link from "next/link";
import { Icon } from "./brand";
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

export function PriceList({ vehicle }: { vehicle: Listing }) {
  const rows = [
    ["Day", formatPaise(vehicle.pricePerDayPaise)],
    ["Half day (12 hours)", formatPaise(vehicle.pricePerHalfDayPaise)],
    ["Refundable deposit", formatPaise(vehicle.depositPaise)],
    ["Late return, per hour", formatPaise(vehicle.lateFeePerHourPaise)],
  ];
  return (
    <dl className="flex flex-col text-base">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-4 border-b border-line py-2.5"
        >
          <dt>{label}</dt>
          <dd className="font-bold">{value}</dd>
        </div>
      ))}
    </dl>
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

const STEPS = [
  { title: "Send a request", text: "Free. Nothing to pay in the app." },
  { title: "The shop calls you", text: "To confirm and agree the price." },
  { title: "Pick up and ride", text: "Pay the shop. Show your licence." },
];

/** The three steps of a booking, so nobody wonders where the payment is. */
export function BookingSteps() {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-extrabold tracking-tight text-navy">How booking works</h2>
      <ol className="grid gap-2 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-extrabold text-white">
              {index + 1}
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-bold text-navy">{step.title}</span>
              <span className="text-[max(0.8125rem,12px)] leading-5 text-muted">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
