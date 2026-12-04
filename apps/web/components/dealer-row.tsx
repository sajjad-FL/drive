import Image from "next/image";
import Link from "next/link";
import { formatPaise, partnerPath, type Listing } from "../lib/listing";
import { Icon } from "./brand";
import { ART } from "./result-card";

export type Dealer = {
  id: string;
  shopName: string;
  /** Vehicles free for the trip. */
  count: number;
  fromPaise: number;
  /** Closest of the dealer's vehicles, when the search knows distances. */
  distanceKm?: number;
  /** Review-weighted rating across the free vehicles, or null when none has a review. */
  rating: number | null;
  reviewCount: number;
  photo?: Listing["photos"][number];
  types: string[];
};

/** The shops behind a list of free vehicles, in the order the vehicles came. */
export function dealersFrom(vehicles: readonly Listing[]): Dealer[] {
  const seen = new Map<string, Dealer & { ratingSum: number }>();
  for (const vehicle of vehicles) {
    const row = seen.get(vehicle.partner.id) ?? {
      id: vehicle.partner.id,
      shopName: vehicle.partner.shopName,
      count: 0,
      fromPaise: vehicle.pricePerDayPaise,
      distanceKm: vehicle.distanceKm,
      rating: null,
      reviewCount: 0,
      ratingSum: 0,
      photo: undefined,
      types: [],
    };
    row.count += 1;
    row.fromPaise = Math.min(row.fromPaise, vehicle.pricePerDayPaise);
    if (vehicle.distanceKm != null) {
      row.distanceKm = Math.min(row.distanceKm ?? vehicle.distanceKm, vehicle.distanceKm);
    }
    if (vehicle.rating != null && vehicle.reviewCount > 0) {
      row.ratingSum += vehicle.rating * vehicle.reviewCount;
      row.reviewCount += vehicle.reviewCount;
      row.rating = Math.round((row.ratingSum / row.reviewCount) * 10) / 10;
    }
    if (!row.photo && vehicle.photos[0]) row.photo = vehicle.photos[0];
    if (!row.types.includes(vehicle.type)) row.types.push(vehicle.type);
    seen.set(vehicle.partner.id, row);
  }
  return [...seen.values()].map((row) => {
    const dealer: Dealer & { ratingSum?: number } = { ...row };
    delete dealer.ratingSum;
    return dealer;
  });
}

/** One shop on the Dealers tab: who, how good, how far, and what is free. */
export function DealerRow({ dealer }: { dealer: Dealer }) {
  return (
    <Link
      href={partnerPath(dealer)}
      className="flex items-center gap-3.5 rounded-[20px] border border-line bg-white p-3 shadow-[0_8px_28px_rgba(9,38,91,0.06)] hover:shadow-[0_16px_40px_rgba(9,38,91,0.12)] md:p-4"
    >
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-sky text-blue">
        {dealer.photo ? (
          <Image
            src={dealer.photo.url}
            alt=""
            width={128}
            height={128}
            sizes="4rem"
            className="h-full w-full object-cover"
          />
        ) : (
          <Icon name="store" className="size-7" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate text-base font-extrabold text-navy">
            {dealer.shopName}
          </span>
          {dealer.rating == null ? (
            <span className="shrink-0 rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
              New
            </span>
          ) : null}
        </span>
        <span className="text-[max(0.8125rem,12px)] text-muted">
          {[
            dealer.rating != null ? `★ ${dealer.rating} (${dealer.reviewCount})` : null,
            dealer.distanceKm != null ? `${dealer.distanceKm} km away` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="text-[max(0.8125rem,12px)] font-bold text-ok">
          {dealer.count} free · from {formatPaise(dealer.fromPaise)} / day
        </span>
        <span className="mt-1.5 flex items-center gap-1.5">
          {dealer.types.map((type) => {
            const art = ART[type] ?? ART.scooter!;
            return (
              <span
                key={type}
                className="flex h-8 w-10 items-center justify-center rounded-lg bg-mist"
              >
                <Image
                  src={art.src}
                  alt=""
                  width={art.width}
                  height={art.height}
                  sizes="2.5rem"
                  className="h-6 w-auto object-contain mix-blend-multiply"
                />
              </span>
            );
          })}
          <span className="ml-1 text-xs font-bold text-blue">See all ›</span>
        </span>
      </span>
    </Link>
  );
}
