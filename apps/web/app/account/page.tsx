import { Suspense } from "react";
import { DeleteAccountForm } from "../../components/delete-account-form";
import { signOut } from "../login/actions";
import Link from "next/link";
import {
  DeskFrame,
  DeskIcon,
  SignOutButton,
  type DeskLink,
} from "../../components/desk-frame";
import { PageMain } from "../../components/page-main";
import { authed } from "../../lib/authed";
import { loadVehicle } from "../../lib/catalog";
import { formatWhen } from "../../lib/listing";
import { pageMeta } from "../../lib/seo";
import { readBookings, statusLabel } from "../../lib/trip-view";

export const metadata = pageMeta({
  title: "Your trips",
  description: "Bookings you make as a customer.",
  path: "/account",
  index: false,
});

const tripLinks: DeskLink[] = [
  { href: "#trips", label: "Trips", current: true, icon: "calendar" },
  { href: "/account/licence", label: "Driving licence", icon: "file" },
  { href: "/search", label: "Find a vehicle", icon: "vehicle" },
];

export default function AccountPage() {
  return (
    <PageMain plain>
      <DeskFrame kicker="Account" title="Your trips" items={tripLinks} footer={<SignOutButton action={signOut} />}>
        <section id="trips" className="flex flex-col gap-3">
          <Suspense
            fallback={
              <p className="text-sm text-muted" aria-live="polite">
                Loading your bookings…
              </p>
            }
          >
            <TripList />
          </Suspense>
        </section>
        <DeleteAccountForm />
      </DeskFrame>
    </PageMain>
  );
}

async function TripList() {
  const result = await authed("/bookings", "GET");
  if (!result.ok) {
    return (
      <p
        role="alert"
        className="rounded-xl bg-[#fff1f2] px-4 py-3 text-sm leading-6 text-[#9f1239]"
      >
        <span className="block font-semibold">Trips could not be loaded</span>
        <span className="mt-1 block">Try again in a minute.</span>
      </p>
    );
  }
  const bookings = readBookings(result.body);
  if (!bookings) {
    return (
      <p role="alert" className="text-sm font-semibold text-navy">
        The booking list could not be read.
      </p>
    );
  }
  if (bookings.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-mist px-6 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-blue shadow-[0_8px_20px_rgba(9,38,91,0.08)]">
          <DeskIcon name="calendar" className="size-7" />
        </span>
        <p className="text-lg font-bold text-navy">No bookings yet</p>
        <p className="max-w-sm text-sm leading-6 text-muted">
          When you book a scooter or bike, the trip shows up here.
        </p>
        <Link
          href="/search"
          className="mt-1 inline-flex min-h-11 items-center rounded-xl bg-blue px-5 text-sm font-semibold text-white"
        >
          Find a vehicle
        </Link>
      </div>
    );
  }
  const names = await Promise.all(
    bookings.map(async (booking) => {
      const loaded = await loadVehicle(booking.vehicleId);
      return loaded.status === "ok"
        ? `${loaded.data.brand} ${loaded.data.model}`
        : "Vehicle";
    }),
  );
  return (
    <ul className="flex flex-col gap-3">
      {bookings.map((booking, index) => (
        <li
          key={booking.id}
          className="relative flex items-center gap-4 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] hover:border-sky-line"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
            <DeskIcon name="vehicle" className="size-6" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="self-start rounded-full bg-sky px-2.5 py-0.5 text-xs font-extrabold text-blue">
              {statusLabel(booking.status)}
            </span>
            <a
              href={`/account/bookings/${booking.id}`}
              className="font-extrabold text-navy after:absolute after:inset-0 after:content-['']"
            >
              {names[index]}
            </a>
            <span className="text-sm text-muted">
              {formatWhen(booking.pickupAt)} to {formatWhen(booking.returnAt)}
            </span>
          </span>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </li>
      ))}
    </ul>
  );
}
