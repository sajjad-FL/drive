import Image from "next/image";
import Link from "next/link";
import { formatPaise, partnerPath, vehiclePath, type Listing } from "../lib/listing";
import { Icon } from "./brand";
import { ART, KIND } from "./result-card";

const TONE: Record<string, string> = {
  car: "from-[#e4efff] to-[#f3f8ff]",
  bike: "from-[#dff6ee] to-[#f1fbf7]",
  scooter: "from-[#e9e9fd] to-[#f5f5ff]",
};

/** One vehicle on the results page: photo, facts, dealer, and the price for the trip. */
export function ResultRow({
  vehicle,
  dates,
  town,
  near,
  total,
  length,
}: {
  vehicle: Listing;
  dates: string;
  town: string;
  near: boolean;
  /** Rent for the whole trip, in paise. */
  total: number | null;
  /** "1 day", "2 days 3 h" */
  length: string;
}) {
  const kind = KIND[vehicle.type] ?? vehicle.type;
  const photo = vehicle.photos[0];
  const art = ART[vehicle.type] ?? ART.scooter!;
  const fuel = vehicle.fuelRule === "same_level" ? "Same fuel" : "Full tank";
  const km = `${vehicle.includedKmPerDay} km/day`;
  const distance =
    vehicle.distanceKm != null ? `${vehicle.distanceKm} km${near ? " away" : ""}` : "";
  const where = [near ? "" : town, distance].filter(Boolean).join(" · ") || vehicle.pickupPoint.name;
  return (
    <article className="relative grid grid-cols-[8.25rem_minmax(0,1fr)] overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)] hover:shadow-[0_16px_40px_rgba(9,38,91,0.12)] md:grid-cols-[11rem_minmax(0,1fr)_9.5rem] md:gap-5 md:rounded-[22px] md:p-3.5 xl:grid-cols-[15.5rem_minmax(0,1fr)_11rem] xl:gap-6">
      <div
        className={`row-span-2 flex items-center justify-center overflow-hidden bg-linear-to-br md:row-span-1 md:min-h-40 md:rounded-2xl ${TONE[vehicle.type] ?? TONE.scooter!}`}
      >
        {photo ? (
          <Image
            src={photo.url}
            alt=""
            width={496}
            height={372}
            sizes="(min-width: 80rem) 16rem, 11rem"
            className="h-full w-full object-cover"
          />
        ) : (
          <Image
            src={art.src}
            alt=""
            width={art.width}
            height={art.height}
            sizes="(min-width: 80rem) 12rem, 8rem"
            className="max-h-36 w-[82%] object-contain mix-blend-multiply"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-col justify-center gap-1 px-3.5 pt-3 md:gap-2.5 md:p-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-[1.0625rem] leading-tight font-extrabold text-navy md:text-lg">
            <Link
              href={`${vehiclePath(vehicle)}?${dates}`}
              className="after:absolute after:inset-0 after:rounded-[20px] after:content-['']"
            >
              {vehicle.brand} {vehicle.model}
            </Link>
          </h3>
          {vehicle.reviewCount > 0 && vehicle.rating != null ? (
            <span className="text-sm font-bold text-navy">
              <span className="text-star">★</span> {vehicle.rating.toFixed(1)}{" "}
              <span className="font-medium text-muted">({vehicle.reviewCount})</span>
            </span>
          ) : (
            <span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
              New
            </span>
          )}
        </div>
        <p className="text-[max(0.8125rem,12px)] text-muted md:hidden">
          {fuel} · {km}
        </p>
        <ul className="hidden flex-wrap gap-1.5 md:flex">
          {[kind, fuel, km].map((fact) => (
            <li
              key={fact}
              className="rounded-lg bg-[#f1f5fb] px-2.5 py-1 text-[0.8125rem] font-semibold text-navy/75"
            >
              {fact}
            </li>
          ))}
        </ul>
        <Link
          href={partnerPath(vehicle.partner)}
          className="relative z-10 flex min-w-0 items-center gap-2 text-navy hover:text-blue md:gap-2.5"
        >
          <span className="flex shrink-0 items-center justify-center text-blue md:size-9 md:rounded-xl md:bg-sky">
            <Icon name="store" className="size-4 md:size-5" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[max(0.8125rem,12px)] font-semibold md:text-[0.9375rem] md:font-bold">
              {vehicle.partner.shopName}
            </span>
            <span className="truncate text-[max(0.8125rem,12px)] text-muted">{where}</span>
          </span>
        </Link>
      </div>

      <div className="flex items-end justify-between gap-2 px-3.5 pt-2 pb-3 md:flex-col md:items-stretch md:justify-center md:gap-1.5 md:border-l md:border-dashed md:border-[#d5dfef] md:p-0 md:pl-5">
        <div>
          <p className="text-xl leading-tight font-extrabold tracking-tight text-navy md:text-2xl">
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-[max(0.8125rem,12px)] font-medium tracking-normal text-muted">
              {" "}
              / day
            </span>
          </p>
          {total != null ? (
            <p className="text-xs font-semibold text-navy/75 md:mt-1">
              {formatPaise(total)} for {length}
            </p>
          ) : null}
        </div>
        {/* The whole card opens the vehicle, so this is only its button face. */}
        <span
          aria-hidden="true"
          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-[10px] bg-blue px-4 text-sm font-bold text-white md:mt-1.5 md:min-h-11 md:rounded-xl"
        >
          <span className="md:hidden">View</span>
          <span className="max-md:hidden">View details</span>
        </span>
      </div>
    </article>
  );
}
