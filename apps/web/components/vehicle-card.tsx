import Image from "next/image";
import Link from "next/link";
import { Tilt3D } from "./tilt-3d";
import {
  formatPaise,
  fuelLabel,
  hourLines,
  partnerPath,
  reviewLabel,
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
        : vehicle.type;
  return (
    <Tilt3D intensity={6}>
      <article className="card-3d flex gap-3 rounded-[18px] border border-line bg-white p-3">
        <div className="w-24 shrink-0">
          <VehiclePhoto vehicle={vehicle} compact />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-lg font-semibold">
            <Link
              href={dates ? `${vehiclePath(vehicle)}?${dates}` : vehiclePath(vehicle)}
              className="inline-flex min-h-12 items-center"
            >
              {vehicle.brand} {vehicle.model}
            </Link>
          </h2>
          <p className="text-sm text-navy/70">
            {kind} · {reviewLabel(vehicle.reviewCount, vehicle.rating)}
          </p>
          <p className="text-lg font-semibold">
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-sm font-medium text-navy/70"> / day</span>
          </p>
          <p className="text-sm leading-5 text-navy/80">
            <Link href={partnerPath(vehicle.partner)} className="font-semibold text-blue">
              {vehicle.partner.shopName}
            </Link>
            {vehicle.distanceKm != null
              ? ` · ${vehicle.distanceKm} km${distanceFrom}`
              : ""}
          </p>
        </div>
      </article>
    </Tilt3D>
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
  if (!photo) {
    return (
      <p
        className={
          compact
            ? "flex h-20 items-center rounded-xl bg-mist px-2 text-xs text-navy/70"
            : "flex min-h-32 items-center rounded-2xl bg-mist px-4 text-base text-navy/70"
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
      width={compact ? 192 : 960}
      height={compact ? 160 : 640}
      sizes={compact ? "6rem" : "(max-width: 32rem) 100vw, 32rem"}
      quality={60}
      priority={eager}
      className={
        compact
          ? "h-20 w-24 rounded-xl object-cover"
          : "aspect-[3/2] w-full rounded-2xl object-cover"
      }
    />
  );
}

export function PriceList({ vehicle }: { vehicle: Listing }) {
  const rows = [
    ["Hour", formatPaise(vehicle.pricePerHourPaise)],
    ["Day", formatPaise(vehicle.pricePerDayPaise)],
    ["Week", formatPaise(vehicle.pricePerWeekPaise)],
    ["Refundable deposit", formatPaise(vehicle.depositPaise)],
    ["Included km each day", String(vehicle.includedKmPerDay)],
    ["Extra km", formatPaise(vehicle.extraKmRatePaise)],
    ["Late hour", formatPaise(vehicle.lateFeePerHourPaise)],
  ];
  return (
    <dl className="flex flex-col text-lg">
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-4 border-b border-navy/10 py-2"
        >
          <dt>{label}</dt>
          <dd className="font-semibold">{value}</dd>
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
