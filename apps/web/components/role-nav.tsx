import Link from "next/link";
import { navLinks, type NavLink, type Viewer } from "../lib/nav";
import { viewer } from "../lib/viewer";
import {
  initials,
  accountName,
  loadLicence,
  msUntil,
  myBookings,
  sessionPhone,
} from "../lib/customer";
import { loadNotifications } from "../app/notifications/actions";
import { Icon } from "./brand";
import { NotificationBell } from "./notification-bell";
import {
  AccountMenu,
  BottomTabs,
  PhoneMenu,
  SiteNavLinks,
  type MenuPerson,
} from "./site-nav";

/** Header links for whoever is signed in. */
export async function SiteNav() {
  return <SiteNavLinks links={navLinks(await viewer())} />;
}

/** The bell whenever someone is signed in. A failed list still leaves the icon up. */
export async function RoleBell() {
  if ((await viewer()) === "guest") return null;
  const result = await loadNotifications();
  return (
    <NotificationBell
      notices={result.ok ? result.notices : []}
      error={result.ok || result.error === "Sign in required" ? "" : result.error}
    />
  );
}

const signInClass =
  "inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white hover:brightness-110";

export function HeaderAccountFallback() {
  return <span aria-hidden="true" className="h-11 w-32" />;
}

/** Desktop: Sign in for guests, or the person's menu. */
export async function HeaderAccountLink() {
  const who = await viewer();
  if (who === "guest") {
    return (
      <Link href="/login" className={signInClass}>
        <Icon name="profile" className="size-5" />
        Sign in
      </Link>
    );
  }
  return <AccountMenu person={await personFor(who)} />;
}

/** Phones: a small Sign in button for guests, next to the menu button. */
export async function PhoneSignIn() {
  if ((await viewer()) !== "guest") return null;
  return (
    <Link
      href="/login"
      className="inline-flex min-h-10 items-center rounded-full bg-sky px-4 text-sm font-bold text-blue"
    >
      Sign in
    </Link>
  );
}

async function personFor(who: Exclude<Viewer, "guest">): Promise<MenuPerson> {
  const help = { href: "/contact", label: "Help & contact", icon: "help" as const };
  if (who !== "customer") {
    const desk =
      who === "partner"
        ? { href: "/partner", label: "My shop", icon: "store" as const }
        : { href: "/admin", label: "Admin", icon: "shield" as const };
    return {
      initials: "",
      short: who === "partner" ? "My shop" : "Admin",
      name: who === "partner" ? "Shop owner" : "Admin",
      phone: await sessionPhone(),
      attention: false,
      items: [desk, help],
    };
  }
  const [licence, phone, given] = await Promise.all([
    loadLicence(),
    sessionPhone(),
    accountName(),
  ]);
  // The sign-up name first. An older account may have given its name with a licence.
  const name = given || (licence !== "error" && licence?.name ? licence.name : "");
  return {
    initials: initials(name),
    short: name ? name.split(/\s+/)[0]! : "Account",
    name: name || "Your account",
    phone,
    attention: false,
    items: [
      { href: "/account", label: "My trips", icon: "trips" },
      { href: "/account/settings", label: "Settings", icon: "settings" },
      help,
    ],
  };
}

const HELP_LINKS: NavLink[] = [
  { href: "/how-it-works", label: "How booking works", icon: "calendar" },
  { href: "/faq", label: "Questions", icon: "help" },
  { href: "/contact", label: "Contact", icon: "chat" },
];

/** Phones: the menu button's place while the person loads. */
export function PhoneMenuFallback() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-navy"
    >
      <Icon name="menu" className="size-5" />
    </span>
  );
}

/** Phones: the menu button and its panel, for whoever is signed in. */

export async function PhoneMenuButton() {
  const who = await viewer();
  const person = who === "guest" ? null : await personFor(who);
  return <PhoneMenu links={phoneLinks(who)} person={person} help={HELP_LINKS} />;
}

function phoneLinks(who: Viewer): NavLink[] {
  return [{ href: "/", label: "Home", icon: "home" }, ...navLinks(who)];
}

/** Phones: the Home, Trips and Profile tabs for customers and guests. */
export async function BottomTabBar() {
  const who = await viewer();
  if (who === "partner" || who === "admin") return null;
  const guest = who === "guest";
  // A dot on Trips while a trip is on the road or a pickup is within a day.
  const bookings = guest ? null : await myBookings();
  const soon = (bookings ?? []).some(
    (booking) =>
      booking.status === "ON_TRIP" ||
      (booking.status === "CONFIRMED" && msUntil(booking.pickupAt) < 86_400_000),
  );
  return (
    <BottomTabs
      tabs={[
        { href: "/", label: "Home", icon: "home" },
        { href: guest ? "/login" : "/account", label: "Trips", icon: "bookings", dot: soon },
        { href: guest ? "/login" : "/account/me", label: "Profile", icon: "profile" },
      ]}
    />
  );
}
