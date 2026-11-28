import Image from "next/image";
import Link from "next/link";
import { Tilt3D } from "./tilt-3d";
import { loadFleet } from "../lib/catalog";
import { partnerPath, TOWNS, type Listing, type Photo } from "../lib/listing";

type Dealer = {
  id: string;
  shopName: string;
  count: number;
  photo?: Photo;
  reviewed: boolean;
};

function dealersOf(vehicles: readonly Listing[]): Dealer[] {
  const seen = new Map<string, Dealer>();
  for (const vehicle of vehicles) {
    const row = seen.get(vehicle.partner.id) ?? {
      id: vehicle.partner.id,
      shopName: vehicle.partner.shopName,
      count: 0,
      photo: vehicle.photos[0],
      reviewed: false,
    };
    row.count += 1;
    if (!row.photo && vehicle.photos[0]) row.photo = vehicle.photos[0];
    if (vehicle.reviewCount > 0 && vehicle.rating != null) row.reviewed = true;
    seen.set(vehicle.partner.id, row);
  }
  return [...seen.values()];
}

export async function OpenTowns() {
  const towns = await Promise.all(
    TOWNS.map(async (town) => {
      const loaded = await loadFleet(town.locality);
      return {
        town,
        vehicles: loaded.status === "ok" ? loaded.data.vehicles : [],
        down: loaded.status === "down",
      };
    }),
  );
  const open = towns.filter((row) => row.vehicles.length > 0);
  const failed = towns.some((row) => row.down);

  if (open.length === 0) {
    return (
      <p className="text-lg leading-8 text-navy/80">
        {failed
          ? "The town list could not be loaded. Try again in a minute."
          : "No town has a vehicle free for the next morning yet."}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {open.map(({ town, vehicles }) => (
        <section key={town.slug} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold">Top dealers</h2>
            <Link
              href={`/${town.slug}`}
              className="inline-flex min-h-12 items-center text-base font-semibold text-blue"
            >
              See all
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {dealersOf(vehicles).map((dealer) => (
              <li key={dealer.id} className="min-w-0">
                <Tilt3D intensity={7} className="h-full">
                  <Link
                    href={partnerPath(dealer)}
                    className="card-3d flex h-full flex-col overflow-hidden rounded-[18px] border border-line bg-white"
                  >
                    {dealer.photo ? (
                      <Image
                        src={dealer.photo.url}
                        alt=""
                        width={320}
                        height={180}
                        sizes="10rem"
                        className="h-24 w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-24 items-center justify-center bg-navy text-3xl font-bold text-white">
                        {dealer.shopName.slice(0, 1)}
                      </span>
                    )}
                    <span className="flex flex-col gap-1 px-3 py-3">
                      <span className="font-semibold">{dealer.shopName}</span>
                      <span className="text-sm text-navy/70">
                        {dealer.count} {dealer.count === 1 ? "vehicle" : "vehicles"}
                        {dealer.reviewed ? "" : " · New"}
                      </span>
                    </span>
                  </Link>
                </Tilt3D>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {failed ? (
        <p className="text-base text-navy/70">Some towns could not be loaded.</p>
      ) : null}
    </div>
  );
}
