import { Suspense } from "react";
import { DeleteAccountForm } from "../../components/delete-account-form";
import { signOut } from "../login/actions";
import { DeskFrame } from "../../components/desk-frame";
import { PageMain, TextLink } from "../../components/page-main";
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

const tripLinks = [
  { href: "#trips", label: "Trips", current: true },
  { href: "/account/licence", label: "Driving licence" },
  { href: "/search", label: "Find a vehicle" },
];

export default function AccountPage() {
  return (
    <PageMain plain>
      <DeskFrame kicker="Account" title="Your trips" items={tripLinks}>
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
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-blue bg-white px-5 text-sm font-bold text-blue"
          >
            Sign out
          </button>
        </form>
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
      <div className="flex flex-col items-start gap-2">
        <p className="text-base font-semibold text-navy">You have no bookings yet.</p>
        <p className="text-sm leading-6 text-muted">
          When you book a scooter or bike, the trip shows up here.
        </p>
        <TextLink href="/search">Find a vehicle</TextLink>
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
          className="relative flex items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-sky-line"
        >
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
          <span aria-hidden="true" className="text-2xl text-muted">
            ›
          </span>
        </li>
      ))}
    </ul>
  );
}
