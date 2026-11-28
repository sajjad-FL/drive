import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "How booking works",
  description: "How a DriveKhom booking moves from a phone code to pickup and return.",
  path: "/how-it-works",
});

export default function HowItWorksPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "How booking works", path: "/how-it-works" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">
        How booking works
      </h1>
      <ol className="flex list-decimal flex-col gap-4 pl-5 text-lg leading-8 text-navy/80">
        <li>Open a town that has vehicles, and choose a scooter or a bike.</li>
        <li>
          Sign in with your phone. We text a 6-digit code. That number is your account.
        </li>
        <li>
          You need an approved driving licence for that vehicle, still valid on the day
          you bring it back.
        </li>
        <li>
          Pay the booking fee in the app. The price is locked then. The vehicle is held
          while the payment goes through. The rest of the rent and the refundable deposit
          are paid to the shop at pickup.
        </li>
        <li>
          The shop accepts the request. If the shop is closed, the time to accept starts
          when it opens. A rejection or no answer refunds the booking fee.
        </li>
        <li>
          At pickup the shop checks your original licence, photographs the vehicle, and
          enters the code shown on your phone. The trip starts only after that.
        </li>
        <li>
          Bring it back with the fuel rule on the vehicle page. Extra kilometres, a late
          return, and damage are paid to the shop and written down in the app.
        </li>
        <li>After the trip is complete you can leave one review for that booking.</li>
      </ol>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/">Towns with vehicles</TextLink>
        <TextLink href="/faq">Questions</TextLink>
        <TextLink href="/refunds">Refunds and cancellation</TextLink>
        <TextLink href="/contact">Contact</TextLink>
      </nav>
    </PageMain>
  );
}
