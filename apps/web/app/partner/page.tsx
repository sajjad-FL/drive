import { CARS_ENABLED, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import Link from "next/link";
import { connection } from "next/server";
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
  requests: { icon: "inbox", group: "Overview" },
  bookings: { icon: "calendar", group: "Bookings" },
  calendar: { icon: "calendar", group: "Bookings" },
  handover: { icon: "key", group: "Bookings" },
  returns: { icon: "return", group: "Bookings" },
  vehicles: { icon: "vehicle", group: "Fleet" },
  pickups: { icon: "pin", group: "Fleet" },
  documents: { icon: "file", group: "Fleet" },
  earnings: { icon: "wallet", group: "Money" },
  reviews: { icon: "star", group: "Money" },
  profile: { icon: "store", group: "Account" },
  settings: { icon: "settings", group: "Account" },
};

const ORDER: PartnerView[] = [
  "requests",
  "bookings",
  "calendar",
  "handover",
  "returns",
  "vehicles",
  "pickups",
  "documents",
  "earnings",
  "reviews",
  "profile",
  "settings",
];

/** Phones: which bottom tab a view belongs to, and where its back link goes. */
const TAB_OF: Record<PartnerView, "home" | "vehicles" | "bookings" | "earnings" | "profile"> = {
  requests: "home",
  bookings: "bookings",
  calendar: "bookings",
  handover: "bookings",
  returns: "bookings",
  vehicles: "vehicles",
  pickups: "profile",
  documents: "profile",
  earnings: "earnings",
  reviews: "profile",
  profile: "profile",
  settings: "profile",
};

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
          <DeskFrame
            kicker="Shop"
            title="Your shop"
            items={shopLinks()}
            footer={signOutRow}
            mobileMenu={false}
          >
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
  // "Today's bookings" reads the clock, so this renders per request.
  await connection();
  const desk = result.ok ? readDesk(result.body) : null;
  const requests = desk
    ? desk.bookings.filter((booking) => booking.status === "REQUESTED").length
    : 0;
  const title = PARTNER_VIEWS.find((row) => row.id === view)?.label ?? "Your shop";
  const tab = TAB_OF[view];
  const back =
    view === "pickups" || view === "documents" || view === "reviews" || view === "settings"
      ? { href: "/partner?view=profile", label: "Store profile" }
      : view === "calendar" || view === "handover" || view === "returns"
        ? { href: "/partner?view=bookings", label: "Bookings" }
        : undefined;

  return (
    <div data-hide-tabs className="contents">
      <DeskFrame
        kicker="Shop"
        title={title}
        hideHeader={view === "requests" || view === "profile"}
        back={back}
        mobileMenu={false}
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
      <ShopTabBar tab={tab} requests={requests} />
    </div>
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
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
  const todays = desk.bookings.filter(
    (booking) =>
      ["REQUESTED", "CONFIRMED", "ON_TRIP"].includes(booking.status) &&
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
        new Date(booking.pickupAt),
      ) === today,
  ).length;
  const attention = desk.documents.filter((doc) => doc.warning !== "ok").length;
  return (
    <>
      {view === "requests" ? (
        <>
          <div className="relative overflow-hidden rounded-[26px] bg-navy-deep p-6 text-white sm:p-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_95%_-20%,rgba(45,140,255,0.6),transparent_50%),radial-gradient(circle_at_0%_120%,rgba(45,140,255,0.25),transparent_45%)]"
            />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-[#7fc4ff] ring-1 ring-white/15">
                  <DeskIcon name="store" className="size-7" />
                </span>
                <div className="flex flex-col gap-1">
                  <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                    Welcome back, {desk.shopName}
                  </h1>
                  <p className="text-sm text-white/80">
                    {requests
                      ? `${requests} new ${requests === 1 ? "request is" : "requests are"} waiting for you.`
                      : attention
                        ? `${attention} ${attention === 1 ? "document needs" : "documents need"} attention.`
                        : "Here is how your shop is doing today."}
                  </p>
                </div>
              </div>
              <Link
                href={desk.pickups.length ? "/partner?view=vehicles" : "/partner?view=pickups"}
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-blue hover:bg-sky"
              >
                <DeskIcon name="plus" className="size-5" />
                {desk.pickups.length ? "Add a vehicle" : "Add a pickup point"}
              </Link>
            </div>
          </div>
          <StatGrid
            stats={[
              {
                label: "Today's bookings",
                value: String(todays),
                icon: "calendar",
                tone: "blue",
                hint: requests ? `${requests} waiting for you` : "Pickups starting today",
              },
              {
                label: "Total vehicles",
                value: String(desk.vehicles.length),
                icon: "vehicle",
                tone: "teal",
                hint: `${desk.vehicles.filter((v) => v.listed && v.status === "approved").length} available`,
              },
              {
                label: "Total earnings",
                value: formatPaise(desk.earnings.completed.partnerPaise),
                icon: "rupee",
                tone: "green",
                hint: `${formatPaise(desk.earnings.open.partnerPaise)} still open`,
              },
              {
                label: "Rating",
                value: average ?? "—",
                icon: "star",
                tone: "amber",
                hint: rated ? `${rated} ${rated === 1 ? "review" : "reviews"}` : "No reviews yet",
              },
            ]}
          />
        </>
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

const TABS = [
  { id: "home", label: "Home", href: "/partner", icon: "inbox" },
  { id: "vehicles", label: "Vehicles", href: "/partner?view=vehicles", icon: "vehicle" },
  { id: "bookings", label: "Bookings", href: "/partner?view=bookings", icon: "calendar" },
  { id: "earnings", label: "Earnings", href: "/partner?view=earnings", icon: "wallet" },
  { id: "profile", label: "Profile", href: "/partner?view=profile", icon: "store" },
] as const;

/** Phones: the dealer app's own bottom tabs, in place of the site tab bar. */
function ShopTabBar({ tab, requests }: { tab: string; requests: number }) {
  return (
    <nav
      aria-label="Shop"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex w-full max-w-lg">
        {TABS.map((item) => {
          const on = item.id === tab;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={on ? "page" : undefined}
              className={`relative inline-flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                on ? "text-blue" : "text-muted"
              }`}
            >
              {on ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-blue" aria-hidden="true" />
              ) : null}
              <DeskIcon name={item.icon} className="size-6" />
              {item.label}
              {item.id === "home" && requests > 0 ? (
                <span className="absolute top-2 right-[calc(50%-1.25rem)] min-w-4 rounded-full bg-[#ef4444] px-1 text-center text-[10px] leading-4 font-bold text-white">
                  {requests}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
