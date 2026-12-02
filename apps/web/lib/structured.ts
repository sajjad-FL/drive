import { absoluteUrl } from "./seo";
import {
  offerPrice,
  ratingNode,
  townInAddress,
  TOWNS,
  vehiclePath,
  type Listing,
  type OpeningHour,
  type Shop,
} from "./listing";

export function breadcrumbList(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function graph(nodes: object[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}

/** Who runs the site and what it is called. Home page only. */
export function siteNodes() {
  const organization = absoluteUrl("/#organization");
  return [
    {
      "@type": "Organization",
      "@id": organization,
      name: "Dwijo",
      url: absoluteUrl("/"),
      areaServed: TOWNS.map((town) => ({ "@type": "City", name: town.name })),
    },
    {
      "@type": "WebSite",
      "@id": absoluteUrl("/#website"),
      name: "Dwijo",
      url: absoluteUrl("/"),
      inLanguage: "en-IN",
      publisher: { "@id": organization },
    },
  ];
}

export function vehicleList(name: string, vehicles: readonly Listing[]) {
  return {
    "@type": "ItemList",
    name,
    numberOfItems: vehicles.length,
    itemListElement: vehicles.map((vehicle, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${vehicle.brand} ${vehicle.model}`,
      url: absoluteUrl(vehiclePath(vehicle)),
    })),
  };
}

const SCHEMA_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function openingHours(hours: readonly OpeningHour[]) {
  return hours.flatMap((hour) => {
    const day = SCHEMA_DAYS[hour.day];
    if (!day || hour.closed || !hour.opens || !hour.closes) return [];
    return [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: `https://schema.org/${day}`,
        opens: hour.opens,
        closes: hour.closes,
      },
    ];
  });
}

export function vehicleNode(vehicle: Listing, path: string) {
  const rating = ratingNode(vehicle.reviewCount, vehicle.rating);
  const images = vehicle.photos.map((photo) => photo.url);
  return {
    "@type": "Product",
    name: `${vehicle.brand} ${vehicle.model}`,
    sku: vehicle.registrationNumber,
    image: images.length > 0 ? images : undefined,
    brand: { "@type": "Brand", name: vehicle.brand },
    aggregateRating: rating,
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: offerPrice(vehicle.pricePerDayPaise),
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        priceCurrency: "INR",
        price: offerPrice(vehicle.pricePerDayPaise),
        unitCode: "DAY",
      },
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
      url: absoluteUrl(path),
      availability: "https://schema.org/InStock",
      seller: { "@type": "AutoRental", name: vehicle.partner.shopName },
    },
  };
}

export function shopNode(shop: Shop, path: string) {
  const rating = ratingNode(shop.reviewCount, shop.rating);
  // Hours and a map point describe one counter, so they need exactly one.
  const only = shop.pickupPoints.length === 1 ? shop.pickupPoints[0] : undefined;
  const hours = only ? openingHours(only.openingHours) : [];
  return {
    "@type": "AutoRental",
    name: shop.shopName,
    url: absoluteUrl(path),
    address: shop.pickupPoints.map((point) => ({
      "@type": "PostalAddress",
      streetAddress: point.address,
      addressLocality: townInAddress(point.address)?.name,
      addressCountry: "IN",
    })),
    image: shop.vehicles.find((vehicle) => vehicle.photos[0])?.photos[0]?.url,
    geo:
      only?.latitude != null && only.longitude != null
        ? {
            "@type": "GeoCoordinates",
            latitude: only.latitude,
            longitude: only.longitude,
          }
        : undefined,
    openingHoursSpecification: hours.length > 0 ? hours : undefined,
    aggregateRating: rating,
  };
}
