import type { Metadata } from "next";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "../components/brand";
import { OpenTowns } from "../components/open-towns";
import { PageMain, TextLink } from "../components/page-main";
import { ThreeShowroom } from "../components/three-showroom";
import { pageMeta } from "../lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Rent a scooter or bike from a verified shop · DriveKhom",
  description:
    "Compare verified rental shops, pay the booking fee in the app, and pay the rest at pickup.",
  path: "/",
});

const STEPS = [
  "Browse dealers and vehicles",
  "Pick your dates and book",
  "Pay the booking fee in the app",
  "Pay the rest at pickup and ride",
] as const;

const FEATURES: readonly { art: string; title: string; body: string }[] = [
  {
    art: "/art/feature-verified.png",
    title: "Many dealers, one app",
    body: "The town's verified rental shops side by side.",
  },
  {
    art: "/art/feature-delivery.png",
    title: CARS_ENABLED ? "Scooters, bikes and cars" : "Scooters and bikes",
    body: "Each shop's own rates, per hour, day or week.",
  },
  {
    art: "/art/feature-browse.png",
    title: "Search and filter",
    body: "By type, price, dealer and distance.",
  },
  {
    art: "/art/feature-pay.png",
    title: "Book and pay the fee",
    body: "UPI or card for the booking fee only.",
  },
  {
    art: "/art/feature-nearby.png",
    title: "Track your booking",
    body: "Status, pickup code and the shop's contact.",
  },
  {
    art: "/art/feature-reviews.png",
    title: "Real reviews",
    body: "Ratings only from completed trips. New shops say New.",
  },
];

const STEP_ART = [
  "/art/feature-browse.png",
  "/art/feature-book.png",
  "/art/feature-pay.png",
  "/art/feature-confirmed.png",
] as const;

export default function Home() {
  return (
    <PageMain plain>
      <section className="hero-road rounded-[24px] px-5 pt-7 pb-24 sm:px-8 sm:pt-10 sm:pb-36">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-4 bottom-3 hidden items-end gap-1 md:flex lg:right-10"
        >
          <Image
            src="/art/bike-classic.png"
            alt=""
            width={336}
            height={224}
            sizes="13rem"
            className="w-52 drop-shadow-xl"
            priority
          />
          <Image
            src="/art/scooter-blue.png"
            alt=""
            width={290}
            height={224}
            sizes="11rem"
            className="w-44 drop-shadow-xl"
            priority
          />
        </div>
        <div className="relative">
        <p className="text-xs font-extrabold tracking-[0.16em] text-[#9db9f5]">KOKRAJHAR</p>
        <h1 className="mt-2 max-w-xl text-3xl font-black text-white sm:text-4xl">
          Book your bike or scooty from trusted dealers in Kokrajhar
        </h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-[#d4e0fb]">
          One app, the town&apos;s rental shops. You pay the booking fee in the app. The
          rest of the rent and the refundable deposit are paid at pickup.
          {CARS_ENABLED ? " Cars can be booked too." : ""}
        </p>
        <Link
          href="/search"
          className="mt-6 flex min-h-14 max-w-xl items-center gap-3 rounded-2xl bg-white px-4 text-base font-medium text-muted shadow-lg shadow-navy-deep/20"
        >
          <Icon name="search" className="size-5 text-navy" />
          <span className="flex-1">Search by vehicle or dealer</span>
          <span className="rounded-xl bg-blue px-3 py-1.5 text-sm font-semibold text-white">
            Find
          </span>
        </Link>
        </div>
      </section>

      <Suspense
        fallback={<p className="text-base text-muted">Checking which towns are open…</p>}
      >
        <OpenTowns />
      </Suspense>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold">How it works</h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className="card-3d flex items-center gap-3 rounded-[18px] border border-line bg-white p-3 lg:flex-col lg:items-start lg:p-4"
            >
              <Image
                src={STEP_ART[index] ?? STEP_ART[0]}
                alt=""
                width={240}
                height={224}
                sizes="5rem"
                className="w-16 shrink-0 lg:w-20"
              />
              <span className="flex items-start gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-extrabold text-white">
                  {index + 1}
                </span>
                <span className="text-sm leading-5 font-semibold">{step}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-extrabold">Why DriveKhom</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <li
              key={feature.title}
              className="flex items-center gap-3 rounded-[18px] border border-line bg-white p-4"
            >
              <Image
                src={feature.art}
                alt=""
                width={240}
                height={224}
                sizes="4rem"
                className="w-16 shrink-0"
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-bold">{feature.title}</span>
                <span className="text-sm leading-5 text-muted">{feature.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <ThreeShowroom />

      <nav className="flex flex-wrap gap-x-5" aria-label="More">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/faq">Questions</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
