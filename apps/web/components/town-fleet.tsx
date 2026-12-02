import { notFound } from "next/navigation";
import { loadFleet } from "../lib/catalog";
import { formatWhen, partnerPath, partnersOf, townBySlug } from "../lib/listing";
import { kolkataWall } from "../lib/when";
import { JsonLd } from "./json-ld";
import Link from "next/link";
import { Icon } from "./brand";
import { RelatedPages } from "./info-page";
import { PageMain, TextLink, TypeChip } from "./page-main";
import { BannerBadges, BannerGlyph, PhotoBanner } from "./photo-banner";
import { ResultCard } from "./result-card";
import { breadcrumbList, graph, vehicleList } from "../lib/structured";

export async function TownFleet({
  params,
  kind,
}: {
  params: Promise<{ city: string }>;
  kind: "all" | "bike-rental" | "scooty-rental";
}) {
  const { city } = await params;
  const town = townBySlug(city);
  if (!town) notFound();
  const loaded = await loadFleet(town.locality);
  // An outage is not a missing page: a 404 here would drop the town from search engines.
  if (loaded.status !== "ok") {
    return (
      <PageMain>
        <h1 className="text-4xl font-semibold tracking-tight text-navy">
          Vehicles in {town.name} could not be loaded
        </h1>
        <p className="text-base text-muted">Try again in a minute.</p>
        <TextLink href="/">Back to the home page</TextLink>
      </PageMain>
    );
  }
  if (loaded.data.vehicles.length === 0) notFound();
  const fleet = loaded.data;
  const type =
    kind === "bike-rental" ? "bike" : kind === "scooty-rental" ? "scooter" : undefined;
  const vehicles = type
    ? fleet.vehicles.filter((vehicle) => vehicle.type === type)
    : fleet.vehicles;
  if (vehicles.length === 0) notFound();

  const title =
    kind === "bike-rental"
      ? `Bike rental in ${town.name}`
      : kind === "scooty-rental"
        ? `Scooty rental in ${town.name}`
        : `Scooter and bike rental in ${town.name}`;
  const partners = partnersOf(vehicles);
  const bikes = fleet.vehicles.some((vehicle) => vehicle.type === "bike");
  const scooters = fleet.vehicles.some((vehicle) => vehicle.type === "scooter");

  const path = kind === "all" ? `/${town.slug}` : `/${town.slug}/${kind}`;
  const crumbs = [
    { name: "Dwijo", path: "/" },
    { name: town.name, path: `/${town.slug}` },
  ];
  if (kind !== "all") crumbs.push({ name: title, path });

  const dates = `pickup=${encodeURIComponent(kolkataWall(fleet.pickupAt))}&return=${encodeURIComponent(kolkataWall(fleet.returnAt))}`;
  return (
    <PageMain plain wide>
      <JsonLd data={graph([breadcrumbList(crumbs), vehicleList(title, vehicles)])} />
      <PhotoBanner full>
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-5 pt-[8.125rem] pb-8 sm:px-6 md:pt-14 md:pb-14 lg:px-8">
          <p className="text-xs font-bold tracking-[0.16em] text-[#9db9f5] uppercase">
            {town.name} · {vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"} free
          </p>
          <h1 className="max-w-2xl text-[2rem] leading-[1.08] font-black tracking-tight text-white italic sm:text-5xl">
            {title}
          </h1>
          <p className="max-w-xl text-[0.9375rem] leading-6 text-white/90">
            {kind === "scooty-rental"
              ? "Scooty is the word used here for a scooter. "
              : kind === "bike-rental"
                ? "These are motorcycles from verified shops. "
                : "Scooters and motorcycles from verified shops in the town. "}
            Prices are the shops&apos; own rates. A vehicle with no reviews is marked New.
          </p>
          <BannerBadges
            items={[
              {
                icon: <BannerGlyph name="calendar" />,
                label: `${formatWhen(fleet.pickupAt)} → ${formatWhen(fleet.returnAt)}`,
              },
              { icon: <BannerGlyph name="rupee" />, label: "Fee in the app, rest at pickup" },
            ]}
          />
        </div>
      </PhotoBanner>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2" aria-label="Vehicle type">
          <TypeChip href={`/${town.slug}`} current={kind === "all"}>
            All
          </TypeChip>
          {bikes ? (
            <TypeChip href={`/${town.slug}/bike-rental`} current={kind === "bike-rental"}>
              Bikes
            </TypeChip>
          ) : null}
          {scooters ? (
            <TypeChip
              href={`/${town.slug}/scooty-rental`}
              current={kind === "scooty-rental"}
            >
              Scooters
            </TypeChip>
          ) : null}
        </nav>
        <Link
          href={`/search?town=${town.slug}&${dates}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-line bg-sky px-4 text-sm font-semibold text-blue hover:bg-white"
        >
          <BannerGlyph name="calendar" />
          Choose other dates
        </Link>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {vehicles.map((vehicle) => (
          <ResultCard key={vehicle.id} vehicle={vehicle} dates={dates} town={town.name} />
        ))}
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold tracking-tight">Shops in {town.name}</h2>
        <ul className="flex flex-wrap gap-2">
          {partners.map((partner) => (
            <li key={partner.id}>
              <Link
                href={partnerPath(partner)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white py-1 pr-4 pl-1.5 text-sm font-semibold text-navy hover:border-sky-line"
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-sky text-blue">
                  <Icon name="store" className="size-4" />
                </span>
                {partner.shopName}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <RelatedPages hrefs={["/how-it-works", "/faq", "/refunds"]} />
    </PageMain>
  );
}
