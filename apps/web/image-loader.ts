"use client";

/**
 * Cloudflare image transformations.
 * https://developers.cloudflare.com/images/transform-images
 * When NEXT_PUBLIC_IMAGE_ZONE is unset, the original photo URL is used.
 */
export default function cloudflareLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  const zone = process.env.NEXT_PUBLIC_IMAGE_ZONE?.replace(/\/$/, "");
  if (!zone) return src;
  const params = [`width=${width}`, `quality=${quality || 60}`, "format=auto"];
  return `${zone}/cdn-cgi/image/${params.join(",")}/${src}`;
}
