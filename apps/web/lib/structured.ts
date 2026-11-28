import { absoluteUrl } from "./seo";
import { offerPrice, ratingNode, type Listing, type Shop } from "./listing";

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
      url: absoluteUrl(path),
      availability: "https://schema.org/InStock",
      seller: { "@type": "AutoRental", name: vehicle.partner.shopName },
    },
  };
}

export function shopNode(shop: Shop, path: string) {
  const rating = ratingNode(shop.reviewCount, shop.rating);
  return {
    "@type": "AutoRental",
    name: shop.shopName,
    url: absoluteUrl(path),
    address: shop.pickupPoints.map((point) => ({
      "@type": "PostalAddress",
      streetAddress: point.address,
    })),
    aggregateRating: rating,
  };
}
