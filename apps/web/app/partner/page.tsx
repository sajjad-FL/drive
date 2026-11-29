import { CARS_ENABLED, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteAccountForm } from "../../components/delete-account-form";
import {
  DeskFrame,
  DeskIcon,
  SignOutButton,
  StatGrid,
  type DeskIconName,
  type DeskLink,
} from "../../components/desk-frame";
import { PartnerDesk } from "../../components/partner-desk";
import { PageMain } from "../../components/page-main";
import { signOut } from "../login/actions";
import { authed } from "../../lib/authed";
import {
  PARTNER_VIEWS,
  readDesk,
  readView,
  type Desk,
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

const MENU: Record<PartnerView, { icon: DeskIconName; group: string }> = {
  requests: { icon: "inbox", group: "Bookings" },
  calendar: { icon: "calendar", group: "Bookings" },
  handover: { icon: "key", group: "Bookings" },
  returns: { icon: "return", group: "Bookings" },
  vehicles: { icon: "vehicle", group: "Fleet" },
  pickups: { icon: "pin", group: "Fleet" },
  documents: { icon: "file", group: "Fleet" },
  earnings: { icon: "wallet", group: "Money" },
  reviews: { icon: "star", group: "Money" },
  settings: { icon: "settings", group: "Account" },
};

const ORDER: PartnerView[] = [
  "requests",
  "calendar",
  "handover",
  "returns",
  "vehicles",
  "pickups",
  "documents",
  "earnings",
  "reviews",
  "settings",
];

function shopLinks(current?: PartnerView, newRequests = 0): DeskLink[] {
  return ORDER.map((id) => {
    const view = PARTNER_VIEWS.find((row) => row.id === id)!;
    return {
      href: id === "requests" ? "/partner" : `/partner?view=${id}`,
      label: view.label,
      current: id === current,
      icon: MENU[id].icon,
      group: MENU[id].group,
      badge: id === "requests" && newRequests > 0 ? String(newRequests) : undefined,
    };
  });
}

const signOutRow = <SignOutButton action={signOut} />;

export default function PartnerPage({ searchParams }: PageProps<"/partner">) {
  return (
    <PageMain plain>
      <Suspense
        fallback={
          <DeskFrame kicker="Shop" title="Your shop" items={shopLinks()} footer={signOutRow}>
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
  const result = await authed("/partner/desk", "GET");
  const desk = result.ok ? readDesk(result.body) : null;
  const requests = desk
    ? desk.bookings.filter((booking) => booking.status === "REQUESTED").length
    : 0;
  const title = PARTNER_VIEWS.find((row) => row.id === view)?.label ?? "Your shop";

  return (
    <DeskFrame
      kicker="Shop"
      title={view === "requests" ? "Your shop" : title}
      subtitle={
        desk ? (
          <p className="inline-flex w-fit items-center gap-2 rounded-full border border-line bg-white py-1 pr-3.5 pl-1.5 text-sm font-semibold text-navy">
            <span className="flex size-7 items-center justify-center rounded-full bg-sky text-blue">
              <DeskIcon name="store" className="size-4" />
            </span>
            {desk.shopName}
          </p>
        ) : null
      }
      action={
        desk && view !== "settings" && view !== "vehicles" ? (
          <Link
            href="/partner?view=vehicles"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue px-4 text-sm font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink"
          >
            <DeskIcon name="plus" className="size-5" />
            Add a vehicle
          </Link>
        ) : null
      }
      items={shopLinks(view, requests)}
      footer={signOutRow}
    >
      {!result.ok ? (
        <p className="text-lg">{result.error}</p>
      ) : !desk ? (
        <p className="text-lg">The shop could not be read.</p>
      ) : view === "settings" ? (
        <DeleteAccountForm />
      ) : (
        <ShopBody desk={desk} view={view} requests={requests} />
      )}
    </DeskFrame>
  );
}

function ShopBody({
  desk,
  view,
  requests,
}: {
  desk: Desk;
  view: PartnerView;
  requests: number;
}) {
  const rated = desk.reviews.length;
  const average = rated
    ? (desk.reviews.reduce((sum, review) => sum + review.rating, 0) / rated).toFixed(1)
    : null;
  return (
    <>
      {view === "requests" ? (
        <StatGrid
          stats={[
            {
              label: "New requests",
              value: String(requests),
              icon: "inbox",
              tone: "blue",
              hint: requests ? "Waiting for your answer" : "All caught up",
            },
            {
              label: "Vehicles",
              value: String(desk.vehicles.length),
              icon: "vehicle",
              tone: "teal",
              hint: "Listed in your shop",
            },
            {
              label: "Open amount",
              value: formatPaise(desk.earnings.open.partnerPaise),
              icon: "rupee",
              tone: "green",
              hint: "Not paid out yet",
            },
            {
              label: "Reviews",
              value: String(rated),
              icon: "star",
              tone: "amber",
              hint: average ? `${average} average` : "No reviews yet",
            },
          ]}
        />
      ) : null}
      <PartnerDesk
        desk={desk}
        cars={CARS_ENABLED}
        rentalConsent={RENTAL_LICENCE_CONSENT}
        view={view}
      />
    </>
  );
}
