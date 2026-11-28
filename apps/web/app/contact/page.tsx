import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Contact",
  description: "How to reach a DriveKhom booking, and the emergency numbers 112 and 108.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Contact", path: "/contact" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">Contact</h1>
      <p className="text-lg leading-8 text-navy/80">
        Sign in with your phone to see a booking and the shop that holds it. The shop
        address and opening hours are on the vehicle page.
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="text-2xl font-semibold">Emergency</h2>
        <p className="text-lg leading-8 text-navy/80">
          For police, fire, or an accident, call 112. For an ambulance, call 108. On a
          trip in the app, SOS shares your location with the shop and with DriveKhom.
        </p>
        <a
          href="tel:112"
          className="inline-flex min-h-14 items-center justify-center rounded-[10px] bg-blue px-5 text-lg font-semibold text-white"
        >
          Call 112
        </a>
        <a
          href="tel:108"
          className="inline-flex min-h-14 items-center justify-center rounded-[10px] border border-line px-5 text-lg font-semibold text-navy"
        >
          Call 108
        </a>
      </section>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/faq">Questions</TextLink>
        <TextLink href="/">Towns with vehicles</TextLink>
      </nav>
    </PageMain>
  );
}
