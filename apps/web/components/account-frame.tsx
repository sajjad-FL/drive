import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import type { BookingStatus } from "@drivekhom/shared";
import { signOut } from "../app/login/actions";
import {
  initials,
  licenceBadge,
  loadLicence,
  myBookings,
  sessionPhone,
} from "../lib/customer";
import { Icon, type IconName } from "./brand";
import { PageMain } from "./page-main";

export type AccountPage = "trips" | "licence" | "settings" | "me";

/** Bookings still ahead of the customer. */
export const UPCOMING = new Set<BookingStatus>([
  "PAYMENT_PENDING",
  "REQUESTED",
  "CONFIRMED",
]);
/** Trips that were ridden. */
export const RIDDEN = new Set<BookingStatus>(["RETURNED", "COMPLETED"]);

/**
 * The customer's own pages. Desktop: a side menu on the left. Phones: the bottom tabs do
 * that job, and pages opened from Account get a round back button.
 */
export function AccountFrame({
  current,
  title,
  intro,
  aside,
  children,
}: {
  current: AccountPage;
  title: string;
  intro?: string;
  /** Next to the title, such as a status. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const back = current === "licence" || current === "settings";
  return (
    <PageMain plain wide>
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] xl:gap-8">
        <div className="hidden lg:sticky lg:top-24 lg:block">
          <Suspense fallback={<SideFallback />}>
            <AccountSide current={current} />
          </Suspense>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-1">
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1.5 text-[max(0.8125rem,12px)] font-semibold text-muted lg:flex"
            >
              <Link href="/account/me" className="hover:text-blue">
                Account
              </Link>
              <Icon name="chevron" className="size-3.5" />
              <span className="text-navy">{title}</span>
            </nav>
            <div className="flex items-center gap-3">
              {back ? (
                <Link
                  href="/account/me"
                  aria-label="Back to account"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-navy hover:bg-mist lg:hidden"
                >
                  <Icon name="back" className="size-5" />
                </Link>
              ) : null}
              <h1
                className={`font-extrabold tracking-tight ${
                  back ? "text-xl lg:text-[2rem]" : "text-[1.75rem] sm:text-[2rem]"
                }`}
              >
                {title}
              </h1>
              {aside ? <span className="ml-auto">{aside}</span> : null}
            </div>
            {intro ? (
              <p className="mt-1 max-w-2xl text-[0.9375rem] leading-6 text-muted">
                {intro}
              </p>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </PageMain>
  );
}

async function AccountSide({ current }: { current: AccountPage }) {
  const [phone, licence, bookings] = await Promise.all([
    sessionPhone(),
    loadLicence(),
    myBookings(),
  ]);
  const name = licence !== "error" && licence?.name ? licence.name : "";
  const badge = licenceBadge(licence);
  const upcoming =
    bookings?.filter((booking) => UPCOMING.has(booking.status)).length ?? 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-[22px] border border-line bg-white p-2.5">
        <div className="relative h-[4.75rem] overflow-hidden rounded-2xl">
          <Image
            src="/art/pack/hero-road-sunset.webp"
            alt=""
            fill
            sizes="16rem"
            className="object-cover object-[center_65%]"
          />
          <span className="absolute inset-0 bg-linear-to-b from-transparent to-[rgba(6,20,52,0.45)]" />
        </div>
        <div className="-mt-7 flex items-end gap-3 px-2.5 pb-3">
          <span className="relative flex size-13 shrink-0 items-center justify-center rounded-[15px] border-[3px] border-white bg-linear-to-b from-[#2d8cff] to-[#0546c2] text-[1.0625rem] font-extrabold text-white">
            {initials(name) || <Icon name="profile" className="size-6" />}
          </span>
          <span className="flex min-w-0 flex-col pt-8">
            <span className="truncate font-extrabold">{name || "Your account"}</span>
            {phone ? (
              <span className="text-[max(0.8125rem,12px)] text-muted">{phone}</span>
            ) : null}
          </span>
        </div>
        <div className="mx-2 mb-1.5 h-px bg-line" />
        <nav aria-label="Your account" className="flex flex-col gap-0.5">
          <SideLink href="/account" icon="trips" current={current === "trips"}>
            My trips
            {upcoming ? (
              <span className="ml-auto rounded-full bg-blue px-2 text-xs leading-5 font-extrabold text-white">
                {upcoming}
              </span>
            ) : null}
          </SideLink>
          <SideLink
            href="/account/licence"
            icon="licence"
            current={current === "licence"}
          >
            Driving licence
            <span
              className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${badge.tone}`}
            >
              {badge.text}
            </span>
          </SideLink>
          <SideLink
            href="/account/settings"
            icon="settings"
            current={current === "settings"}
          >
            Settings
          </SideLink>
          <p className="px-3 pt-3 pb-1 text-[11px] font-extrabold tracking-[0.07em] text-[#9aa5b8] uppercase">
            Support
          </p>
          <SideLink href="/contact" icon="help" current={false}>
            Help & contact
          </SideLink>
          <form action={signOut}>
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-3 rounded-[13px] px-3 text-[0.9375rem] font-semibold text-[#33405a] hover:bg-[#fff1f2] hover:text-[#be123c]"
            >
              <Icon name="logout" className="size-[1.15rem]" />
              Sign out
            </button>
          </form>
        </nav>
      </div>
      <RideCard />
    </div>
  );
}

function SideLink({
  href,
  icon,
  current,
  children,
}: {
  href: string;
  icon: IconName;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`relative flex min-h-11 items-center gap-3 rounded-[13px] px-3 text-[0.9375rem] font-semibold ${
        current
          ? "bg-sky text-blue before:absolute before:top-2.5 before:bottom-2.5 before:-left-2.5 before:w-1 before:rounded-r before:bg-blue"
          : "text-[#33405a] hover:bg-mist"
      }`}
    >
      <Icon name={icon} className="size-[1.15rem] shrink-0" />
      {children}
    </Link>
  );
}

/** A photo card that leads back to the search. */
export function RideCard() {
  return (
    <Link
      href="/search"
      className="group relative flex min-h-48 flex-col justify-end overflow-hidden rounded-[22px] p-4 text-white"
    >
      <Image
        src="/art/road-photo-680.webp"
        alt=""
        fill
        sizes="17rem"
        className="object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <span className="absolute inset-0 bg-linear-to-b from-[rgba(6,20,52,0.05)] to-[rgba(6,20,52,0.85)]" />
      <span className="relative font-extrabold">Find your next ride</span>
      <span className="relative mt-1 text-[max(0.8125rem,12px)] leading-5 text-white/85">
        Scooties, bikes and cars from verified shops in Guwahati.
      </span>
      <span className="relative mt-3 inline-flex min-h-9 w-fit items-center gap-1.5 rounded-[10px] bg-white px-3 text-[max(0.8125rem,12px)] font-extrabold text-blue">
        Find a vehicle
        <Icon name="chevron" className="size-3.5" />
      </span>
    </Link>
  );
}

function SideFallback() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="bone h-[22rem] rounded-[22px]" />
      <div className="bone h-48 rounded-[22px]" />
    </div>
  );
}
