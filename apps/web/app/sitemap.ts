import type { MetadataRoute } from "next";
import { loadFleet } from "../lib/catalog";
import { partnerPath, partnersOf, rentalKind, TOWNS, vehiclePath } from "../lib/listing";
import { absoluteUrl } from "../lib/seo";

const PAGES = [
  "/",
  "/how-it-works",
  "/faq",
  "/contact",
  "/privacy",
  "/terms",
  "/refunds",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const urls = new Map<string, string>();
  for (const path of PAGES) urls.set(path, absoluteUrl(path));
  for (const town of TOWNS) {
    const fleet = await loadFleet(town.locality);
    if (fleet.status !== "ok" || fleet.data.vehicles.length === 0) continue;
    urls.set(`/${town.slug}`, absoluteUrl(`/${town.slug}`));
    for (const vehicle of fleet.data.vehicles) {
      const kind = rentalKind(vehicle.type);
      if (!kind) continue;
      urls.set(`/${town.slug}/${kind}`, absoluteUrl(`/${town.slug}/${kind}`));
    }
    for (const vehicle of fleet.data.vehicles)
      urls.set(vehiclePath(vehicle), absoluteUrl(vehiclePath(vehicle)));
    for (const partner of partnersOf(fleet.data.vehicles)) {
      urls.set(partnerPath(partner), absoluteUrl(partnerPath(partner)));
    }
  }
  return [...urls.values()].map((url) => ({ url }));
}
