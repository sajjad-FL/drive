import { CARS_ENABLED, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RowsLoader } from "../../components/loader";
import { DeleteAccountForm } from "../../components/delete-account-form";
import {
  DeskFrame,
  DeskIcon,
  SignOutButton,
  type DeskIconName,
  type DeskLink,
  type DeskTab,
} from "../../components/desk-frame";
import { PartnerDesk } from "../../components/partner-desk";
import { ShopDashboard } from "../../components/shop-dashboard";
import { ShopWaiting } from "../../components/shop-waiting";
import { signOut } from "../login/actions";
import { authed } from "../../lib/authed";
import {
  PARTNER_VIEWS,
  readDesk,
  readView,
  type Desk,
  type PartnerView,
} from "../../lib/partner-desk";
import { pageMeta } from "../../lib/seo";

export const metadata = pageMeta({
  title: "Your shop",
  description: "Requests, vehicles, handover, and earnings for your shop.",
  path: "/partner",
  index: false,
});

type Section = "home" | "bookings" | "vehicles" | "earnings" | "profile";

/** The menu item (and phone tab) each view belongs to. */
const SECTION_OF: Record<PartnerView, Section> = {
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

const MENU = [
  { id: "home", label: "Dashboard", href: "/partner", icon: "inbox" },
  { id: "bookings", label: "Bookings", href: "/partner?view=bookings", icon: "calendar" },
  { id: "vehicles", label: "Vehicles", href: "/partner?view=vehicles", icon: "vehicle" },
  { id: "earnings", label: "Earnings", href: "/partner?view=earnings", icon: "wallet" },
  { id: "profile", label: "Store profile", href: "/partner?view=profile", icon: "store" },
] as const;

function shopLinks(current?: Section, newRequests = 0): DeskLink[] {
  return MENU.map((item) => ({
    href: item.href,
    label: item.label,
    icon: item.icon,
    current: item.id === current,
    badge: item.id === "home" && newRequests > 0 ? String(newRequests) : undefined,
  }));
}

/** Tabs for the menu items that hold more than one page. */
function shopTabs(view: PartnerView, desk: Desk | null): DeskTab[] | undefined {
  const tab = (
    id: PartnerView,
    label: string,
    count = 0,
    icon?: DeskIconName,
  ): DeskTab => ({
    href: `/partner?view=${id}`,
    label,
    current: id === view,
    badge: count > 0 ? String(count) : undefined,
    icon,
  });
  const status = (name: string) =>
    desk?.bookings.filter((booking) => booking.status === name).length;
  switch (SECTION_OF[view]) {
    case "bookings":
      return [
        tab("bookings", "All bookings", 0, "file"),
        tab("calendar", "Calendar", 0, "calendar"),
        tab("handover", "Handover", status("CONFIRMED"), "key"),
        tab("returns", "Return", status("ON_TRIP"), "return"),
      ];
    case "profile":
      return [
        tab("profile", "Profile"),
        tab("pickups", "Pickup points"),
        tab("reviews", "Reviews"),
        tab("settings", "Settings"),
      ];
    default:
      return undefined;
  }
}

const signOutRow = <SignOutButton action={signOut} />;

export default function PartnerPage({ searchParams }: PageProps<"/partner">) {
  return (
    <main data-wide className="flex w-full flex-col gap-5">
      <Suspense
        fallback={
          <DeskFrame
            title="Your shop"
            items={shopLinks()}
            footer={signOutRow}
            mobileMenu={false}
            phoneFooter={false}
            wide
          >
            <RowsLoader label="Loading your shop…" />
          </DeskFrame>
        }
      >
        <Shop searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Shop({ searchParams }: Pick<PageProps<"/partner">, "searchParams">) {
  const view = readView((await searchParams).view);
  const result = await authed("/partner/desk", "GET");
  // "Today's bookings" reads the clock, so this renders per request.
  await connection();
  const desk = result.ok ? readDesk(result.body) : null;
  // Until an admin approves the shop, the desk is closed: show where the request stands.
  if (desk && desk.shopStatus !== "approved") {
    return (
      <ShopWaiting shopName={desk.shopName} status={desk.shopStatus} signOut={signOutRow} />
    );
  }
  const requests = desk
    ? desk.bookings.filter((booking) => booking.status === "REQUESTED").length
    : 0;
  const section = SECTION_OF[view];
  const viewLabel = PARTNER_VIEWS.find((row) => row.id === view)?.label ?? "Your shop";
  const title = MENU.find((item) => item.id === section)?.label ?? viewLabel;
  // Phones open these from the Store profile list, so they get a back link, not the tabs.
  const fromHub = section === "profile" && view !== "profile";

  return (
    <div data-hide-tabs className="contents">
      <DeskFrame
        title={title}
        phoneTitle={fromHub ? viewLabel : undefined}
        hideHeader={view === "requests"}
        back={
          fromHub ? { href: "/partner?view=profile", label: "Store profile" } : undefined
        }
        tabs={shopTabs(view, desk)}
        phoneTabs={section !== "profile"}
        mobileMenu={false}
        items={shopLinks(section, requests)}
        footer={signOutRow}
        phoneFooter={view === "profile"}
        wide
      >
        {!result.ok ? (
          <p className="text-lg">{result.error}</p>
        ) : !desk ? (
          <p className="text-lg">The shop could not be read.</p>
        ) : view === "settings" ? (
          <DeleteAccountForm />
        ) : (
          <ShopBody desk={desk} view={view} />
        )}
      </DeskFrame>
      <ShopTabBar tab={section} requests={requests} />
    </div>
  );
}

function ShopBody({ desk, view }: { desk: Desk; view: PartnerView }) {
  const now = new Date();
  const body = (
    <PartnerDesk
      desk={desk}
      cars={CARS_ENABLED}
      rentalConsent={RENTAL_LICENCE_CONSENT}
      view={view}
      now={now.getTime()}
    />
  );
  return view === "requests" ? (
    <ShopDashboard desk={desk} now={now} requests={body} />
  ) : (
    body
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
    <>
      {/* Room under the page as tall as the bar, so the last button is never hidden under it. */}
      <div
        aria-hidden="true"
        className="h-[calc(6rem+env(safe-area-inset-bottom))] shrink-0 md:hidden"
      />
      <nav
        aria-label="Shop"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 md:hidden"
      >
        <div className="mx-auto flex w-full max-w-lg gap-1 rounded-[26px] border border-white/60 bg-white/70 p-1.5 shadow-[0_10px_30px_-10px_rgba(9,38,91,0.35)] backdrop-blur-xl backdrop-saturate-150">
          {TABS.map((item) => {
            const on = item.id === tab;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={on ? "page" : undefined}
                className={`relative inline-flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-semibold transition-colors ${
                  on ? "bg-[#e9edf3] text-blue" : "text-muted hover:bg-mist"
                }`}
              >
                <DeskIcon name={item.icon} className="size-6" />
                {item.label}
                {item.id === "home" && requests > 0 ? (
                  <span className="absolute top-1 right-[calc(50%-1.25rem)] min-w-4 rounded-full bg-[#ef4444] px-1 text-center text-[10px] leading-4 font-bold text-white">
                    {requests}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
