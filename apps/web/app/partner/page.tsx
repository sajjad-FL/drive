import { CARS_ENABLED, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import { Suspense } from "react";
import { DeleteAccountForm } from "../../components/delete-account-form";
import { DeskFrame, StatGrid } from "../../components/desk-frame";
import { PartnerDesk } from "../../components/partner-desk";
import { PageMain } from "../../components/page-main";
import { signOut } from "../login/actions";
import { authed } from "../../lib/authed";
import { readDesk } from "../../lib/partner-desk";
import { formatPaise } from "../../lib/when";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Your shop",
  description: "Requests, vehicles, handover, and earnings for your shop.",
  path: "/partner",
  index: false,
});

const shopLinks = [
  { href: "#requests", label: "Requests" },
  { href: "#calendar", label: "Calendar" },
  { href: "#vehicles", label: "Vehicles" },
  { href: "#pickups", label: "Pickup points" },
  { href: "#documents", label: "Documents" },
  { href: "#handover", label: "Handover" },
  { href: "#returns", label: "Return" },
  { href: "#earnings", label: "Earnings" },
  { href: "#reviews", label: "Reviews" },
];

export default function PartnerPage() {
  return (
    <PageMain plain>
      <DeskFrame kicker="Shop" title="Your shop" items={shopLinks}>
        <Suspense fallback={<p className="text-lg">Loading your shop…</p>}>
          <Shop />
        </Suspense>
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
    </PageMain>
  );
}

async function Shop() {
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
      />
    </>
  );
}
