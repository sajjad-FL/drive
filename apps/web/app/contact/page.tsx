import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain } from "../../components/page-main";
import { InfoHero, InfoIcon, RelatedPages } from "../../components/info-page";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Contact",
  description:
    "How to reach the shop that holds your Dwijo booking in Guwahati, and the emergency numbers 112 and 108.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <PageMain plain narrow>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "Dwijo", path: "/" },
            { name: "Contact", path: "/contact" },
          ]),
        ])}
      />
      <InfoHero
        icon="phone"
        eyebrow="Help"
        title="Contact"
        lead="Sign in with your phone to see a booking and the shop that holds it. The shop address and opening hours are on the vehicle page."
      />
      <section className="flex flex-col gap-5 rounded-[22px] border border-[#fecdd3] bg-white p-6 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#ffe4e6] text-[#be123c]">
            <InfoIcon name="alert" className="size-6" />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-extrabold text-navy">Emergency</h2>
            <p className="text-base leading-7 text-navy/80">
              For police, fire, or an accident, call 112. For an ambulance, call 108. On a
              trip in the app, SOS shares your location with the shop and with Dwijo.
            </p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href="tel:112"
            className="flex min-h-16 items-center justify-center gap-3 rounded-2xl bg-[#be123c] px-5 text-lg font-bold text-white hover:bg-[#9f1239]"
          >
            <InfoIcon name="phone" className="size-6" />
            Call 112
            <span className="text-sm font-medium text-white/80">Police, fire, accident</span>
          </a>
          <a
            href="tel:108"
            className="flex min-h-16 items-center justify-center gap-3 rounded-2xl border-2 border-[#fecdd3] bg-[#fff1f2] px-5 text-lg font-bold text-[#be123c] hover:border-[#fda4af]"
          >
            <InfoIcon name="phone" className="size-6" />
            Call 108
            <span className="text-sm font-medium">Ambulance</span>
          </a>
        </div>
      </section>
      <RelatedPages hrefs={["/how-it-works", "/faq", "/"]} />
    </PageMain>
  );
}
