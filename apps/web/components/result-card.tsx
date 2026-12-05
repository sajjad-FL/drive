import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatPaise, partnerPath, vehiclePath, type Listing } from "../lib/listing";

export const KIND: Record<string, string> = { car: "Car", bike: "Bike", scooter: "Scooty" };

export const ART: Record<string, { src: string; width: number; height: number }> = {
  car: { src: "/art/pack/car-white-suv.webp", width: 495, height: 330 },
  bike: { src: "/art/pack/bike-blue.webp", width: 375, height: 345 },
  scooter: { src: "/art/pack/scooty-blue.webp", width: 330, height: 345 },
};

/** A search result: photo, name, rating, facts, price, and the dealer underneath. */
export function ResultCard({
  vehicle,
  dates,
  town,
  availability,
}: {
  vehicle: Listing;
  dates?: string;
  town?: string;
  /** For tomorrow, on the shop page. Booked greys the photo and adds a Booked tag. */
  availability?: "free" | "booked";
}) {
  const booked = availability === "booked";
  const kind = KIND[vehicle.type] ?? vehicle.type;
  const photo = vehicle.photos[0];
  const art = ART[vehicle.type] ?? ART.scooter!;
  const distance = vehicle.distanceKm != null ? `${vehicle.distanceKm} km` : "";
  const where = [town, distance].filter(Boolean).join(" · ") || vehicle.pickupPoint.name;
  return (
    <article
      className={`relative flex flex-col gap-3 rounded-[20px] border p-3 sm:p-4 ${
        booked
          ? "border-line bg-[#f8fafc] shadow-none"
          : "border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.08)]"
      }`}
    >
      <div className="flex gap-3 sm:gap-4">
        <div
          // self-center: the box hugs the photo instead of stretching to the text's height,
          // so the Booked tag sits on the picture.
          className={`relative flex w-[42%] max-w-48 shrink-0 items-center justify-center self-center overflow-hidden rounded-xl bg-white ${
            booked ? "[&_img]:opacity-70 [&_img]:grayscale" : ""
          }`}
        >
          {booked ? (
            <span className="absolute top-2 left-2 z-[1] inline-flex items-center gap-1 rounded-full bg-[#1e293b]/85 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white uppercase backdrop-blur-sm">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              Booked
            </span>
          ) : null}
          {photo ? (
            <Image
              src={photo.url}
              alt=""
              width={360}
              height={270}
              sizes="(max-width: 40rem) 42vw, 12rem"
              quality={60}
              className="aspect-[4/3] w-full rounded-xl object-cover"
            />
          ) : (
            <Image
              src={art.src}
              alt=""
              width={art.width}
              height={art.height}
              sizes="(max-width: 40rem) 42vw, 12rem"
              className="aspect-[4/3] w-full object-contain mix-blend-multiply"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
          <h3 className="text-[1.0625rem] leading-tight font-extrabold text-navy">
            <Link
              href={dates ? `${vehiclePath(vehicle)}?${dates}` : vehiclePath(vehicle)}
              className="after:absolute after:inset-0 after:rounded-[20px] after:content-['']"
            >
              {vehicle.brand} {vehicle.model}
            </Link>
          </h3>
          <p className="flex items-center gap-1 text-sm">
            {vehicle.reviewCount > 0 && vehicle.rating != null ? (
              <>
                <span className="text-star">★</span>
                <span className="font-bold text-navy">{vehicle.rating.toFixed(1)}</span>
                <span className="text-muted">
                  ({vehicle.reviewCount} review{vehicle.reviewCount === 1 ? "" : "s"})
                </span>
              </>
            ) : (
              <span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
                New
              </span>
            )}
          </p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[max(0.8125rem,12px)] text-navy/80">
            <Fact icon={<KindIcon />}>{kind}</Fact>
            <Fact icon={<FuelIcon />}>
              {vehicle.fuelRule === "same_level" ? "Same fuel" : "Full tank"}
            </Fact>
            <Fact icon={<RoadIcon />}>{formatPaise(vehicle.pricePerHalfDayPaise)} / 12 h</Fact>
          </ul>
          <p className={`mt-0.5 text-xl font-extrabold ${booked ? "text-navy/60" : "text-navy"}`}>
            {formatPaise(vehicle.pricePerDayPaise)}
            <span className="text-base font-semibold"> / day</span>
          </p>
          {booked ? (
            <p className="flex items-center gap-1.5 text-[max(0.8125rem,12px)] font-semibold text-[#b45309]">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[#f59e0b]" />
              Booked tomorrow
            </p>
          ) : availability === "free" ? (
            <p className="flex items-center gap-1.5 text-[max(0.8125rem,12px)] font-semibold text-ok">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-ok" />
              Free tomorrow
            </p>
          ) : null}
        </div>
      </div>
      <Link
        href={partnerPath(vehicle.partner)}
        className="relative z-10 flex items-center gap-3 rounded-xl bg-sky/80 px-3 py-2.5 hover:bg-sky"
      >
        <span className="text-blue">
          <StoreIcon />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[0.9375rem] font-bold text-navy">
            {vehicle.partner.shopName}
          </span>
          <span className="truncate text-[max(0.8125rem,12px)] text-navy/75">{where}</span>
        </span>
        <span className="text-navy">
          <ChevronIcon />
        </span>
      </Link>
    </article>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1 whitespace-nowrap">
      <span className="text-navy/60">{icon}</span>
      {children}
    </li>
  );
}

function Svg({ children, size = 15 }: { children: ReactNode; size?: number }) {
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

const KindIcon = () => (
  <Svg>
    <circle cx="6" cy="17" r="2.5" />
    <circle cx="18" cy="17" r="2.5" />
    <path d="M8.5 17h7l-2-8h3l2 8" />
  </Svg>
);
const FuelIcon = () => (
  <Svg>
    <path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10" />
    <path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3" />
  </Svg>
);
const RoadIcon = () => (
  <Svg>
    <path d="M6 21 9 3M18 21 15 3M12 5v2M12 11v2M12 17v2" />
  </Svg>
);
const StoreIcon = () => (
  <Svg size={26}>
    <path d="M3 9 5 4h14l2 5" />
    <path d="M4 9v11h16V9" />
    <path d="M3 9h18M9 20v-6h6v6" />
  </Svg>
);
const ChevronIcon = () => (
  <Svg size={20}>
    <path d="m9 6 6 6-6 6" />
  </Svg>
);
