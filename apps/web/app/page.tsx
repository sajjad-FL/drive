import type { Metadata } from "next";
import { Suspense } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import Image from "next/image";
import {
  HeroArt,
  HeroFinder,
  HeroFinderWithDates,
  VehicleTypes,
} from "../components/home-hero";
import { OpenTowns } from "../components/open-towns";
import { PageMain, TextLink } from "../components/page-main";
import { pageMeta } from "../lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Rent a scooter or bike from a verified shop · DriveKhom",
  description:
    "Compare verified rental shops, pay the booking fee in the app, and pay the rest at pickup.",
  path: "/",
});

const STEPS = [
  { art: "/art/feature-browse.webp", text: "Browse dealers and vehicles" },
  { art: "/art/feature-book.webp", text: "Pick your dates and book" },
  { art: "/art/feature-pay.webp", text: "Pay the booking fee" },
  { art: "/art/feature-confirmed.webp", text: "Pay the rest at pickup and ride" },
] as const;

const TRUST = [
  {
    art: "/art/feature-verified.webp",
    title: "Verified shops",
    body: "Papers checked by DriveKhom",
  },
  {
    art: "/art/feature-pay.webp",
    title: "Fee now, rest at pickup",
    body: "No full payment upfront",
  },
  {
    art: "/art/feature-reviews.webp",
    title: "Real reviews only",
    body: "From completed trips",
  },
] as const;

export default function Home() {
  return (
    <PageMain plain>
      <section className="grid overflow-hidden rounded-[28px] bg-navy md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-3.5 px-5 pt-7 pb-2 text-white sm:px-8 md:py-10">
          <p className="text-xs font-extrabold tracking-[0.16em] text-[#9db9f5]">
            KOKRAJHAR
          </p>
          <h1 className="text-3xl font-black sm:text-4xl">
            {CARS_ENABLED
              ? "Rent a scooty, bike or car from trusted dealers"
              : "Rent a scooty or bike from trusted dealers"}
          </h1>
          <p className="text-[15px] leading-7 text-[#d4e0fb]">
            One app, the town&apos;s verified rental shops. Pay the booking fee here and
            the rest, with the refundable deposit, at pickup.
          </p>
          <Suspense fallback={<HeroFinder />}>
            <HeroFinderWithDates />
          </Suspense>
        </div>
        <HeroArt />
      </section>

      <Suspense fallback={null}>
        <VehicleTypes />
      </Suspense>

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
              key={step.text}
              className="card-3d flex items-center gap-3 rounded-[18px] border border-line bg-white p-3 lg:flex-col lg:items-start lg:p-4"
            >
              <Image
                src={step.art}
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
                <span className="text-sm leading-5 font-semibold">{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <ul className="grid rounded-[20px] border border-sky-line bg-sky md:grid-cols-3">
        {TRUST.map((item) => (
          <li key={item.title} className="flex items-center gap-3 px-5 py-4">
            <Image
              src={item.art}
              alt=""
              width={240}
              height={224}
              sizes="3rem"
              className="w-11 shrink-0"
            />
            <span className="flex flex-col">
              <span className="text-sm font-extrabold">{item.title}</span>
              <span className="text-xs text-muted">{item.body}</span>
            </span>
          </li>
        ))}
      </ul>

      <nav className="flex flex-wrap gap-x-5" aria-label="More">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/faq">Questions</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
