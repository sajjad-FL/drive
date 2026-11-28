import type { Metadata } from "next";
import { JsonLd } from "../../components/json-ld";
import { PageMain, TextLink } from "../../components/page-main";
import { pageMeta } from "../../lib/seo";
import { breadcrumbList, graph } from "../../lib/structured";

export const metadata: Metadata = pageMeta({
  title: "Refunds and cancellation",
  description: "When a DriveKhom booking fee is refunded, and when it is kept.",
  path: "/refunds",
});

export default function RefundsPage() {
  return (
    <PageMain>
      <JsonLd
        data={graph([
          breadcrumbList([
            { name: "DriveKhom", path: "/" },
            { name: "Refunds and cancellation", path: "/refunds" },
          ]),
        ])}
      />
      <h1 className="text-4xl font-semibold tracking-tight text-navy">
        Refunds and cancellation
      </h1>
      <p className="text-lg leading-8 text-navy/80">
        The booking fee is the amount paid in the app. The rest of the rent and the
        deposit are settled with the shop, so a refund here is a refund of that fee unless
        a decision says otherwise.
      </p>
      <ul className="flex list-disc flex-col gap-3 pl-5 text-lg leading-8 text-navy/80">
        <li>
          If the shop rejects the request, or does not answer in time, the fee is refunded
          in full.
        </li>
        <li>
          If you cancel well before pickup, the fee is refunded. If you cancel later, part
          of the fee is kept. The window and the share are shown before you pay.
        </li>
        <li>
          If nobody hands the vehicle over within the no-show time after pickup, the
          booking ends and the fee is kept.
        </li>
        <li>
          If the shop cancels after it has confirmed, the fee is refunded and a coupon is
          added to your account.
        </li>
        <li>
          If a payment arrives after the hold on the vehicle has already expired, the fee
          is refunded.
        </li>
      </ul>
      <p className="text-lg leading-8 text-navy/80">
        One date change is free when you ask early enough and the vehicle is still free.
        Extra kilometres, late fees, and damage are paid to the shop. They are not a
        refund.
      </p>
      <nav className="flex flex-col" aria-label="Related pages">
        <TextLink href="/how-it-works">How booking works</TextLink>
        <TextLink href="/terms">Terms</TextLink>
        <TextLink href="/faq">Questions</TextLink>
      </nav>
    </PageMain>
  );
}
