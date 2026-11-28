import type { Metadata } from "next";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import Link from "next/link";
import { PageMain, TextLink } from "../components/page-main";
import { OpenTowns } from "../components/open-towns";
import { ThreeShowroom } from "../components/three-showroom";
import { Tilt3D } from "../components/tilt-3d";
import { pageMeta } from "../lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Rent a scooter or bike from a verified shop · DriveKhom",
  description:
    "Compare verified rental shops, pay the booking fee in the app, and pay the rest at pickup.",
  path: "/",
});

export default function Home() {
  return (
    <PageMain>
      <h1 className="text-3xl font-semibold tracking-tight text-navy">
        Book a bike or scooty from trusted dealers in Kokrajhar
      </h1>
      <ThreeShowroom />
      <p className="max-w-2xl text-base leading-7 text-muted">
        One app, the town&apos;s rental shops. You pay the booking fee in the app. The
        rest of the rent and the refundable deposit are paid at pickup.
        {CARS_ENABLED ? " Cars can be booked too." : ""}
      </p>
      <Tilt3D>
        <Link
          href="/search"
          className="btn-3d flex min-h-14 items-center justify-between rounded-2xl bg-blue px-5 text-base font-semibold text-white"
        >
          <span>Search by vehicle or dealer</span>
          <span aria-hidden="true">→</span>
        </Link>
      </Tilt3D>
      <Suspense
        fallback={<p className="text-lg text-navy/70">Checking which towns are open…</p>}
      >
        <OpenTowns />
      </Suspense>
      <nav className="flex flex-col" aria-label="More">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/faq">Questions</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
