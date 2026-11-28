import { notFound } from "next/navigation";
import { loadFleet } from "../lib/catalog";
import { formatWhen, partnerPath, partnersOf, townBySlug } from "../lib/listing";
import { kolkataWall } from "../lib/when";
import { JsonLd } from "./json-ld";
import { PageMain, TextLink, TypeChip } from "./page-main";
import { breadcrumbList, graph } from "../lib/structured";
import { VehicleCard } from "./vehicle-card";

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
  if (loaded.status !== "ok" || loaded.data.vehicles.length === 0) notFound();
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
    { name: "DriveKhom", path: "/" },
    { name: town.name, path: `/${town.slug}` },
  ];
  if (kind !== "all") crumbs.push({ name: title, path });

  return (
    <PageMain plain narrow>
      <JsonLd data={graph([breadcrumbList(crumbs)])} />
      <section className="hero-photo flex flex-col gap-3 rounded-[24px] px-5 pt-7 pb-24 sm:px-8 sm:pb-28">
        <h1 className="text-3xl font-black tracking-tight text-white">{title}</h1>
        <p className="text-sm leading-6 text-[#d4e0fb]">
          {kind === "scooty-rental"
            ? "Scooty is the word used here for a scooter. "
            : kind === "bike-rental"
              ? "These are motorcycles from verified shops. "
              : "Scooters and motorcycles from verified shops in the town. "}
          Prices below are the shops&apos; own rates. This list is what is free from{" "}
          {formatWhen(fleet.pickupAt)} to {formatWhen(fleet.returnAt)}. A vehicle with no
          reviews is marked New.
        </p>
        <p className="text-sm leading-6 text-[#d4e0fb]">
          You pay the booking fee in the app. The rest of the rent, and the refundable
          deposit, are paid to the shop when you pick the vehicle up.
        </p>
      </section>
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
      <nav className="flex flex-wrap gap-x-5" aria-label="Related pages">
        {partners.map((partner) => (
          <TextLink key={partner.id} href={partnerPath(partner)}>
            {partner.shopName}
          </TextLink>
        ))}
        <TextLink href="/search">Choose dates</TextLink>
        <TextLink href="/how-it-works">How booking works</TextLink>
      </nav>
      <div className="flex flex-col gap-3">
        {vehicles.map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            vehicle={vehicle}
            dates={`pickup=${encodeURIComponent(kolkataWall(fleet.pickupAt))}&return=${encodeURIComponent(kolkataWall(fleet.returnAt))}`}
          />
        ))}
      </div>
    </PageMain>
  );
}
