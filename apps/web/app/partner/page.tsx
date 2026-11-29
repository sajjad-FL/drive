import { CARS_ENABLED, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import { Suspense } from "react";
import { DeleteAccountForm } from "../../components/delete-account-form";
import { DeskFrame, StatGrid, type DeskLink } from "../../components/desk-frame";
import { PartnerDesk } from "../../components/partner-desk";
import { PageMain } from "../../components/page-main";
import { signOut } from "../login/actions";
import { authed } from "../../lib/authed";
import {
  PARTNER_VIEWS,
  readDesk,
  readView,
  type PartnerView,
} from "../../lib/partner-desk";
import { formatPaise } from "../../lib/when";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Your shop",
  description: "Requests, vehicles, handover, and earnings for your shop.",
  path: "/partner",
  index: false,
});

function shopLinks(current?: PartnerView): DeskLink[] {
  return PARTNER_VIEWS.map((view) => ({
    href: view.id === "requests" ? "/partner" : `/partner?view=${view.id}`,
    label: view.label,
    current: view.id === current,
  }));
}

export default function PartnerPage({ searchParams }: PageProps<"/partner">) {
  return (
    <PageMain plain>
      <Suspense
        fallback={
          <DeskFrame kicker="Shop" title="Your shop" items={shopLinks()}>
            <p className="text-lg">Loading your shop…</p>
          </DeskFrame>
        }
      >
        <Shop searchParams={searchParams} />
      </Suspense>
    </PageMain>
  );
}

async function Shop({ searchParams }: Pick<PageProps<"/partner">, "searchParams">) {
  const view = readView((await searchParams).view);
  return (
    <DeskFrame kicker="Shop" title="Your shop" items={shopLinks(view)}>
      <ShopBody view={view} />
      <DeleteAccountForm />
      <form action={signOut}>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-line bg-white px-5 text-sm font-semibold text-navy"
        >
          Sign out
        </button>
      </form>
    </DeskFrame>
  );
}

async function ShopBody({ view }: { view: PartnerView }) {
  const result = await authed("/partner/desk", "GET");
  if (!result.ok) return <p className="text-lg">{result.error}</p>;
  const desk = readDesk(result.body);
  if (!desk) return <p className="text-lg">The shop could not be read.</p>;
  const requests = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <>
      <p className="text-sm font-medium text-muted">{desk.shopName}</p>
      <StatGrid
        stats={[
          { label: "New requests", value: String(requests.length) },
          { label: "Vehicles", value: String(desk.vehicles.length) },
          { label: "Open amount", value: formatPaise(desk.earnings.open.partnerPaise) },
          { label: "Reviews", value: String(desk.reviews.length) },
        ]}
      />
      <PartnerDesk
        desk={desk}
        cars={CARS_ENABLED}
        rentalConsent={RENTAL_LICENCE_CONSENT}
        view={view}
      />
    </>
  );
}
