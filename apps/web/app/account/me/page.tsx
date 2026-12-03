import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { AccountFrame, RIDDEN, UPCOMING } from "../../../components/account-frame";
import { Icon, type IconName } from "../../../components/brand";
import { RowsLoader } from "../../../components/loader";
import { signOut } from "../../login/actions";
import {
  initials,
  licenceBadge,
  loadLicence,
  myBookings,
  sessionPhone,
} from "../../../lib/customer";
import { pageMeta } from "../../../lib/seo";

export const metadata = pageMeta({
  title: "Account",
  description: "Your Dwijo account: licence, settings and help.",
  path: "/account/me",
  index: false,
});

export default function AccountHomePage() {
  return (
    <AccountFrame current="me" title="Account">
      <Suspense fallback={<RowsLoader label="Loading your account…" count={3} />}>
        <Hub />
      </Suspense>
    </AccountFrame>
  );
}

async function Hub() {
  const [phone, licence, bookings] = await Promise.all([
    sessionPhone(),
    loadLicence(),
    myBookings(),
  ]);
  const name = licence !== "error" && licence?.name ? licence.name : "";
  const badge = licenceBadge(licence);
  const licenceLine =
    licence === "error"
      ? "Could not be loaded"
      : !licence
        ? "Add it once to start booking"
        : licence.reviewStatus === "approved"
          ? "Approved · you can book"
          : licence.reviewStatus === "pending"
            ? "In review · you can book once it is approved"
            : "Not accepted · send a clearer photo";
  return (
    <div className="flex max-w-3xl flex-col">
      <div className="relative overflow-hidden rounded-[24px] p-5 text-white">
        <Image
          src="/art/pack/hero-road-sunset-phone.webp"
          alt=""
          fill
          priority
          sizes="(max-width: 48rem) 100vw, 48rem"
          className="object-cover object-[center_60%]"
        />
        <span className="absolute inset-0 bg-linear-to-b from-[rgba(6,20,52,0.25)] to-[rgba(6,20,52,0.85)]" />
        <div className="relative flex items-center gap-3.5">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-[17px] bg-white text-lg font-extrabold text-blue">
            {initials(name) || <Icon name="profile" className="size-7" />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-xl font-extrabold">
              {name || "Your account"}
            </span>
            {phone ? <span className="text-sm text-white/85">{phone}</span> : null}
          </span>
        </div>
        <dl className="relative mt-5 grid grid-cols-3 gap-2">
          <Stat
            label="Upcoming"
            value={
              bookings
                ? String(bookings.filter((b) => UPCOMING.has(b.status)).length)
                : "–"
            }
          />
          <Stat
            label="Trips done"
            value={
              bookings ? String(bookings.filter((b) => RIDDEN.has(b.status)).length) : "–"
            }
          />
          <Stat
            label="Licence"
            value={badge.text}
            tone={badge.attention ? "text-[#fcd34d]" : ""}
          />
        </dl>
      </div>

      <Group title="Your account">
        <Row
          href="/account/licence"
          icon="licence"
          title="Driving licence"
          line={licenceLine}
          tone={badge.attention ? "bg-[#fff4dc] text-[#b45309]" : undefined}
        />
        <Row
          href="/account/settings"
          icon="settings"
          title="Settings"
          line="Your details, deleting the account"
        />
      </Group>

      <Group title="Support">
        <Row href="/faq" icon="help" title="Questions and answers" />
        <Row href="/contact" icon="chat" title="Contact us" line="Help with a booking" />
        <Row
          href="/partner"
          icon="store"
          title="Rent out your vehicles"
          line="For shop owners"
        />
      </Group>

      <form action={signOut} className="mt-4">
        <button
          type="submit"
          className="flex min-h-16 w-full items-center gap-3 rounded-[20px] border border-line bg-white px-4 text-[0.9375rem] font-bold text-[#be123c] hover:bg-[#fff1f2]"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-[#fff1f2]">
            <Icon name="logout" className="size-5" />
          </span>
          Sign out
        </button>
      </form>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "",
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col-reverse rounded-[14px] border border-white/20 bg-white/15 px-3 py-2 backdrop-blur-sm">
      <dt className="text-[11px] text-white/85">{label}</dt>
      <dd className={`truncate text-[1.0625rem] font-extrabold ${tone}`}>{value}</dd>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h2 className="mb-2 px-1.5 text-[11px] font-extrabold tracking-[0.07em] text-muted uppercase">
        {title}
      </h2>
      <div className="overflow-hidden rounded-[20px] border border-line bg-white">
        {children}
      </div>
    </section>
  );
}

function Row({
  href,
  icon,
  title,
  line,
  tone = "bg-sky text-blue",
}: {
  href: string;
  icon: IconName;
  title: string;
  line?: string;
  tone?: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center gap-3 border-line px-4 py-3 hover:bg-mist [&:not(:first-child)]:border-t"
    >
      <span
        className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone}`}
      >
        <Icon name={icon} className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-[0.9375rem] font-bold">{title}</span>
        {line ? (
          <span className="text-[max(0.8125rem,12px)] text-muted">{line}</span>
        ) : null}
      </span>
      <Icon name="chevron" className="ml-auto size-4 shrink-0 text-muted" />
    </Link>
  );
}
