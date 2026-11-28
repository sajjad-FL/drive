import type { Metadata } from "next";
import { rootEnv } from "./root-env";

export function siteUrl(): string {
  const raw = rootEnv("SITE_URL") || "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

export function absoluteUrl(path: string): string {
  return new URL(path, siteUrl()).href;
}

const GOOGLE_SITE_VERIFICATION = /^[A-Za-z0-9_-]{8,200}$/;
const GA_MEASUREMENT_ID = /^G-[A-Za-z0-9]{4,}$/;

/** Content value only. Empty or malformed tokens emit no meta tag. */
export function googleSiteVerification(): string | undefined {
  const token = rootEnv("GOOGLE_SITE_VERIFICATION").trim();
  if (!GOOGLE_SITE_VERIFICATION.test(token)) return undefined;
  return token;
}

/** Empty unless the env value is a GA4 measurement id. */
export function gaMeasurementId(): string {
  const id = rootEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID").trim();
  return GA_MEASUREMENT_ID.test(id) ? id : "";
}

export function pageMeta(input: {
  title: string;
  description: string;
  path: string;
  index?: boolean;
  image?: string;
}): Metadata {
  const index = input.index !== false;
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: input.path },
    robots: { index, follow: true },
    openGraph: {
      title: input.title,
      description: input.description,
      url: input.path,
      siteName: "DriveKhom",
      type: "website",
      images: [
        input.image
          ? { url: input.image, alt: input.title }
          : { url: "/opengraph-image", alt: "DriveKhom" },
      ],
    },
  };
}
