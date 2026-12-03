import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountFrame } from "../../../components/account-frame";
import { DeleteAccountForm } from "../../../components/delete-account-form";
import { RowsLoader } from "../../../components/loader";
import { loadLicence, sessionPhone, type LicenceStatus } from "../../../lib/customer";
import { pageMeta } from "../../../lib/seo";
import { signOut } from "../../login/actions";

export const metadata = pageMeta({
  title: "Account settings",
  description: "Your details, signing out and deleting your Dwijo account.",
  path: "/account/settings",
  index: false,
});

export default function AccountSettingsPage() {
  return (
    <AccountFrame
      current="settings"
      title="Settings"
      intro="Your details, this device, and your account."
    >
      <Suspense fallback={<RowsLoader label="Loading your settings…" count={2} />}>
        <Settings />
      </Suspense>
    </AccountFrame>
  );
}

async function Settings() {
  const [phone, licence] = await Promise.all([sessionPhone(), loadLicence()]);
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Details phone={phone} licence={licence} />

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Badge>
              <path d="M9 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H9M16 17l5-5-5-5M21 12H9" />
            </Badge>
            <div className="flex flex-col gap-0.5">
              <h2 className="text-base font-bold">Sign out</h2>
              <p className="text-sm leading-5 text-muted">
                Sign out on this device. Sign in again with a code sent to your phone.
              </p>
            </div>
          </div>
          <form action={signOut} className="shrink-0">
            <button
              type="submit"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-line bg-white px-5 text-sm font-bold text-navy hover:bg-mist sm:w-auto"
            >
              Sign out
            </button>
          </form>
        </div>
      </Card>

      <p className="flex items-start gap-2.5 rounded-[18px] bg-sky/60 p-4 text-[max(0.8125rem,12px)] leading-5 text-navy">
        <Glyph className="mt-0.5 size-4 shrink-0 text-blue">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </Glyph>
        Dwijo never asks for your login code. Do not share it, even with a shop.
      </p>

      <div className="rounded-[22px] border border-[#fecdd3] bg-white p-5 sm:p-6">
        <DeleteAccountForm />
      </div>
    </div>
  );
}

function Details({
  phone,
  licence,
}: {
  phone: string;
  licence: LicenceStatus | null | "error";
}) {
  const known = licence === "error" ? null : licence;
  const status =
    licence === "error"
      ? { text: "Could not load", tone: "bg-[#eef2f8] text-muted" }
      : !known
        ? { text: "Not sent yet", tone: "bg-[#fff4dc] text-[#b45309]" }
        : known.reviewStatus === "approved"
          ? { text: "Approved", tone: "bg-[#e6f8ec] text-[#15803d]" }
          : known.reviewStatus === "pending"
            ? { text: "In review", tone: "bg-sky text-blue" }
            : { text: "Not accepted", tone: "bg-[#fff1f2] text-[#be123c]" };
  return (
    <Card>
      <h2 className="text-base font-bold">Your details</h2>
      <dl className="mt-2 divide-y divide-line">
        <Item
          label="Name"
          value={
            known?.name || (
              <span className="font-medium text-muted">Added with your licence</span>
            )
          }
          note="As on your driving licence"
          action={{ href: "/account/licence", label: known?.name ? "Change" : "Add" }}
        >
          <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0" />
        </Item>
        <Item label="Phone" value={phone || "—"} note="Your login. Codes are sent here.">
          <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
          <path d="M11 18.5h2" />
        </Item>
        <Item
          label="Driving licence"
          value={
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-extrabold ${status.tone}`}
            >
              {status.text}
            </span>
          }
          action={{
            href: "/account/licence",
            label: known && known.reviewStatus !== "rejected" ? "View" : "Send",
          }}
        >
          <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Z" />
          <path d="M14 3v5h5" />
        </Item>
      </dl>
    </Card>
  );
}

function Item({
  label,
  value,
  note,
  action,
  children,
}: {
  label: string;
  value: ReactNode;
  note?: string;
  action?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-3.5 first:pt-2 last:pb-0">
      <Badge>{children}</Badge>
      <div className="flex min-w-0 flex-1 flex-col">
        <dt className="text-[max(0.8125rem,12px)] text-muted">{label}</dt>
        <dd className="truncate font-bold text-navy">{value}</dd>
        {note ? <dd className="text-[max(0.8125rem,12px)] text-muted">{note}</dd> : null}
      </div>
      {action ? (
        <Link
          href={action.href}
          className="inline-flex min-h-10 shrink-0 items-center rounded-xl bg-sky px-3.5 text-sm font-bold text-blue hover:bg-[#dbe8ff]"
        >
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
      {children}
    </section>
  );
}

function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
      <Glyph className="size-5">{children}</Glyph>
    </span>
  );
}

function Glyph({ children, className }: { children: ReactNode; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
