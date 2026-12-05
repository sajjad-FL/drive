import Image from "next/image";
import Link from "next/link";
import { Icon } from "./brand";
import { Tilt3D } from "./tilt-3d";
import { loadFleet, loadShop } from "../lib/catalog";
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

/**
 * The town list only holds vehicles free for tomorrow, so a dealer with bookings looks
 * smaller than it is. Count every vehicle the shop lists instead.
 */
async function withShopCounts(dealers: Dealer[]): Promise<Dealer[]> {
  return Promise.all(
    dealers.map(async (dealer) => {
      const shop = await loadShop(dealer.id);
      return shop.status === "ok" && shop.data.vehicles.length > 0
        ? { ...dealer, count: shop.data.vehicles.length }
        : dealer;
    }),
  );
}

export async function OpenTowns() {
  const towns = await Promise.all(
    TOWNS.map(async (town) => {
      const loaded = await loadFleet(town.locality);
      const vehicles = loaded.status === "ok" ? loaded.data.vehicles : [];
      return {
        town,
        vehicles,
        dealers: await withShopCounts(dealersOf(vehicles)),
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
      {open.map(({ town, dealers }) => (
        <section key={town.slug} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-2xl font-extrabold tracking-tight">Top dealers</h2>
            <Link
              href={`/${town.slug}`}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-blue"
            >
              See all
              <Icon name="chevron" className="size-4" />
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {dealers.map((dealer) => (
              <li key={dealer.id} className="min-w-0">
                <Tilt3D intensity={7} className="h-full">
                  <Link
                    href={partnerPath(dealer)}
                    className="flex h-full flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)] hover:shadow-[0_16px_40px_rgba(9,38,91,0.12)]"
                  >
                    {dealer.photo ? (
                      <Image
                        src={dealer.photo.url}
                        alt=""
                        width={320}
                        height={180}
                        sizes="(min-width: 64rem) 14rem, 10rem"
                        className="h-28 w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-28 w-full items-center justify-center bg-linear-to-br from-[#e4efff] to-[#f5f8ff] text-blue">
                        <span className="flex size-12 items-center justify-center rounded-2xl bg-white shadow-[0_6px_16px_rgba(9,38,91,0.08)]">
                          <Icon name="store" className="size-6" />
                        </span>
                      </span>
                    )}
                    <span className="flex flex-col gap-1 px-3 py-3">
                      <span className="truncate font-bold">{dealer.shopName}</span>
                      <span className="text-xs text-muted">
                        {dealer.count} {dealer.count === 1 ? "vehicle" : "vehicles"}
                      </span>
                      {dealer.reviewed ? null : (
                        <span className="self-start rounded-full bg-sky px-2 py-0.5 text-[11px] font-extrabold text-blue">
                          New
                        </span>
                      )}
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
