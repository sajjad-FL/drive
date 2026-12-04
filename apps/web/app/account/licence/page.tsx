import { CARS_ENABLED, DRIVING_LICENCE_CONSENT } from "@drivekhom/shared";
import { Suspense, type ReactNode } from "react";
import { AccountFrame } from "../../../components/account-frame";
import { LicenceForm } from "../../../components/licence-form";
import { RowsLoader } from "../../../components/loader";
import { loadLicence, type LicenceStatus } from "../../../lib/customer";
import { pageMeta } from "../../../lib/seo";

export const metadata = pageMeta({
  title: "Driving licence",
  description: "Upload a driving licence for the vehicle you want to book.",
  path: "/account/licence",
  index: false,
});

const KIND: Record<string, string> = { scooter: "Scooty", bike: "Bike", car: "Car" };

/** Only a path on this site, so the link back after the upload cannot leave Dwijo. */
function safeNext(value: string | undefined): string | undefined {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : undefined;
}

export default function LicencePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <AccountFrame
      current="licence"
      title="Driving licence"
      intro="A booking needs an approved licence that covers the vehicle and is still valid when you bring it back. The file stays private."
    >
      <Suspense fallback={<RowsLoader label="Loading your licence…" count={1} />}>
        <Licence searchParams={searchParams} />
      </Suspense>
    </AccountFrame>
  );
}

async function Licence({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  const licence = await loadLicence();
  const current = licence === "error" ? null : licence;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-6">
      {/* Narrower screens: the status first, above the form. */}
      <div className="xl:hidden">
        <StatusCard licence={licence} />
      </div>
      <section className="rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-7">
        {current && current.reviewStatus !== "rejected" ? (
          <p className="mb-5 rounded-xl bg-mist px-4 py-3 text-sm text-navy">
            You already sent a licence. Send a new one only if it has been renewed or
            covers more vehicles.
          </p>
        ) : null}
        <LicenceForm
          cars={CARS_ENABLED}
          consent={DRIVING_LICENCE_CONSENT}
          name={current?.name ?? ""}
          next={next}
        />
      </section>
      <aside className="flex flex-col gap-4 xl:sticky xl:top-24">
        <div className="max-xl:hidden">
          <StatusCard licence={licence} />
        </div>
        <div className="rounded-[20px] border border-line bg-white p-5">
          <p className="font-extrabold">What happens next</p>
          <ol className="mt-3 flex flex-col gap-3">
            <Next
              icon={
                <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3" />
              }
            >
              You send the licence once.
            </Next>
            <Next
              icon={
                <>
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m16 16 4.5 4.5" />
                </>
              }
            >
              We check it, usually within a day.
            </Next>
            <Next icon={<path d="m5 12 5 5L20 7" />}>
              You book any vehicle it covers. The shop sees the original at pickup.
            </Next>
          </ol>
        </div>
        <p className="flex items-start gap-2.5 rounded-[18px] bg-mist p-4 text-[max(0.8125rem,12px)] leading-5 text-muted">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="mt-0.5 size-4 shrink-0 text-blue"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          Only Dwijo reviewers see the file. It is deleted when you delete your account.
        </p>
      </aside>
    </div>
  );
}

function StatusCard({ licence }: { licence: LicenceStatus | null | "error" }) {
  if (licence === "error") {
    return (
      <div className="rounded-[20px] border border-line bg-white p-5 text-sm text-muted">
        Your licence status could not be loaded.
      </div>
    );
  }
  const state = !licence
    ? { label: "Not sent yet", tone: "bg-[#fff4dc] text-[#b45309]" }
    : licence.reviewStatus === "approved"
      ? { label: "Approved", tone: "bg-[#e6f8ec] text-[#15803d]" }
      : licence.reviewStatus === "pending"
        ? { label: "In review", tone: "bg-sky text-blue" }
        : { label: "Not accepted", tone: "bg-[#fff1f2] text-[#be123c]" };
  return (
    <div className="rounded-[20px] border border-line bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="font-extrabold">Your licence</p>
        <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${state.tone}`}>
          {state.label}
        </span>
      </div>
      {licence ? (
        <dl className="mt-3 flex flex-col gap-2 text-sm">
          {licence.name ? <Row label="Name" value={licence.name} /> : null}
          <Row
            label="Covers"
            value={licence.vehicleTypes.map((type) => KIND[type] ?? type).join(", ")}
          />
          <Row
            label="Valid till"
            value={new Intl.DateTimeFormat("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date(licence.expiresAt))}
          />
          {licence.reviewStatus === "rejected" && licence.reviewReason ? (
            <Row label="Reason" value={licence.reviewReason} />
          ) : null}
        </dl>
      ) : (
        <p className="mt-2 text-sm leading-6 text-muted">
          Send it below to start booking.
        </p>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  );
}

function Next({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-sm leading-5 text-navy">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {icon}
        </svg>
      </span>
      <span className="pt-1.5">{children}</span>
    </li>
  );
}
