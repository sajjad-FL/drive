"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  decideDispute,
  issueCoupon,
  refundBooking,
  reviewItem,
  saveAdminSettings,
  type ActionResult,
} from "../app/admin/actions";
import type { AdminDesk, DeskBooking, DeskCase, DeskSettings } from "../lib/admin-desk";
import type { AdminSection } from "../lib/admin-sections";
import { Meter } from "./desk-frame";
import { formatPaise, kolkataLabel } from "../lib/when";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const quietClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[0.9375rem] font-semibold text-navy hover:border-sky-line disabled:opacity-60";
const inputClass = "w-full";
const softPanelClass = "rounded-2xl border border-line bg-mist/70 p-4";

type RuleKey = Exclude<keyof DeskSettings, "carsEnabled" | "documentWarnDays">;
type Rule = { key: RuleKey; label: string };

const settingsGroups: { title: string; detail: string; rules: Rule[] }[] = [
  {
    title: "Booking and payments",
    detail: "Pricing, payment holds, availability gaps, and cancellation policy.",
    rules: [
      { key: "bookingFeeBps", label: "Booking fee, basis points" },
      { key: "paymentHoldMinutes", label: "Payment hold, minutes" },
      { key: "bookingGapMinutes", label: "Gap between bookings, minutes" },
      {
        key: "fullRefundCancelHours",
        label: "Full-refund cancellation window, hours",
      },
      {
        key: "lateCancelKeepFeeBps",
        label: "Late-cancel fee kept, basis points",
      },
      { key: "deliveryFeePerKmPaise", label: "Delivery fee per kilometre, paise" },
    ],
  },
  {
    title: "Trip operations",
    detail: "Response windows, handover checks, date changes, and breakdown support.",
    rules: [
      { key: "partnerAcceptMinutes", label: "Partner acceptance window, minutes" },
      { key: "noShowAfterHours", label: "No-show window, hours" },
      {
        key: "freeDateChangeMinHours",
        label: "Minimum notice for a free date change, hours",
      },
      { key: "freeDateChangeCount", label: "Free date changes" },
      { key: "breakdownCallMinutes", label: "Breakdown callback window, minutes" },
      { key: "breakdownFixHours", label: "Breakdown resolution window, hours" },
      { key: "handoverPhotoMin", label: "Minimum handover photos" },
    ],
  },
  {
    title: "Communication and privacy",
    detail: "Customer reminders, partner responses, and private-document retention.",
    rules: [
      { key: "pickupReminderHours", label: "Pickup reminder, hours" },
      { key: "readyReplyMinutes", label: "Ready reply window, minutes" },
      { key: "idDocumentRetentionDays", label: "ID document retention, days" },
    ],
  },
];

const rules = settingsGroups.flatMap((group) => group.rules);

export function AdminSectionView({
  desk,
  section,
}: {
  desk: AdminDesk;
  section: AdminSection;
}) {
  const view = {
    queue: <Queue desk={desk} />,
    today: <Today desk={desk} />,
    bookings: <Bookings desk={desk} />,
    disputes: <Cases desk={desk} />,
    refunds: <Refunds desk={desk} />,
    coupons: <Coupons desk={desk} />,
    settings: <SettingsForm settings={desk.settings} />,
    reports: <Reports desk={desk} />,
  } satisfies Record<AdminSection, ReactNode>;
  return <div className="admin-dashboard">{view[section]}</div>;
}

function SectionHeading({
  eyebrow,
  title,
  detail,
  count,
}: {
  eyebrow: string;
  title: string;
  detail?: string;
  count?: number;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-[11px] font-bold tracking-[0.14em] text-blue uppercase">
          {eyebrow}
        </p>
        <h2 className="text-xl! font-extrabold! tracking-tight text-navy">{title}</h2>
        {detail ? <p className="text-sm leading-6 text-muted">{detail}</p> : null}
      </div>
      {count !== undefined ? (
        <span className="inline-flex min-w-8 items-center justify-center rounded-full bg-sky px-2.5 py-1 text-sm font-bold text-blue">
          {count}
        </span>
      ) : null}
    </div>
  );
}

function Queue({ desk }: { desk: AdminDesk }) {
  // Dwijo only connects customers to dealers, so the one check is the dealer:
  // check their shop papers on WhatsApp, then approve the shop here once.
  // Its vehicles show to customers straight after.
  return (
    <section id="queue" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Approval queue"
        title="Dealers to approve"
        detail="Check the shop’s papers on WhatsApp before making a decision."
        count={desk.partners.length}
      />
      {desk.partners.length === 0 ? (
        <div className={`${softPanelClass} flex items-center gap-3`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="m6 12 4 4 8-8" />
            </svg>
          </span>
          <div>
            <p className="font-bold text-navy">Queue cleared</p>
            <p className="text-sm leading-6 text-muted">
              No dealer applications need review.
            </p>
          </div>
        </div>
      ) : null}
      {desk.partners.map((partner) => (
        <ReviewCard
          key={partner.id}
          kind="partners"
          id={partner.id}
          title={partner.shopName}
          detail="New dealer"
          papers={[
            {
              label: "Trade licence",
              paper: "tradeLicence",
              has: partner.papers.tradeLicence,
            },
            { label: "Aadhaar card", paper: "aadhaar", has: partner.papers.aadhaar },
            { label: "GST certificate", paper: "gst", has: partner.papers.gst },
          ].map((row) => ({
            ...row,
            href: `/admin/papers/${partner.id}/${row.paper}`,
          }))}
        />
      ))}
    </section>
  );
}

function ReviewCard({
  kind,
  id,
  title,
  detail,
  papers,
}: {
  kind: string;
  id: string;
  title: string;
  detail: string;
  papers?: { label: string; has: boolean; href: string }[];
}) {
  const form = useForm();
  return (
    <form
      className={`${softPanelClass} flex flex-col gap-3`}
      onSubmit={(event) => {
        event.preventDefault();
        // The clicked button carries the decision; FormData only includes it
        // when the submitter is passed in.
        const data = new FormData(event.currentTarget, event.nativeEvent.submitter);
        const decision = String(data.get("decision") ?? "");
        if (decision !== "approve" && decision !== "reject") {
          form.fail("Choose Approve or Reject");
          return;
        }
        void form.run(() =>
          reviewItem({
            kind,
            id,
            decision,
            reason: String(data.get("reason") ?? ""),
          }),
        );
      }}
    >
      <h3 className="text-lg font-bold text-navy">{title}</h3>
      <p className="text-[0.9375rem] leading-7 text-navy">{detail}</p>
      {papers?.length ? (
        <ul className="grid gap-2 sm:grid-cols-3">
          {papers.map((paper) => (
            <li
              key={paper.label}
              className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3 py-2.5"
            >
              <span className="text-sm font-semibold text-navy">{paper.label}</span>
              {paper.has ? (
                <a
                  href={paper.href}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-lg bg-sky px-2.5 py-1 text-xs font-bold text-blue hover:bg-blue hover:text-white"
                >
                  View
                </a>
              ) : (
                <span className="shrink-0 text-xs font-medium text-muted">Not given</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Reason
        <input className={inputClass} name="reason" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="submit"
          name="decision"
          value="approve"
          className={buttonClass}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          Approve
        </button>
        <button
          type="submit"
          name="decision"
          value="reject"
          className={quietClass}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          Reject
        </button>
      </div>
      <FormNote error={form.error} note={form.note} />
    </form>
  );
}

function Today({ desk }: { desk: AdminDesk }) {
  const pickups = desk.bookings.filter((booking) =>
    desk.todayPickupIds.includes(booking.id),
  );
  const returns = desk.bookings.filter((booking) =>
    desk.todayReturnIds.includes(booking.id),
  );
  return (
    <section id="today" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Daily schedule"
        title="Today"
        detail="Pickups and returns in India Standard Time."
        count={pickups.length + returns.length}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <div className={softPanelClass}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-bold text-navy">Pickups</h3>
            <span className="text-xs font-bold text-blue">{pickups.length}</span>
          </div>
          {pickups.length === 0 ? (
            <p className="text-sm leading-6 text-muted">No pickups today.</p>
          ) : null}
          <div className="flex flex-col gap-3">
            {pickups.map((booking) => (
              <BookingLine key={booking.id} desk={desk} booking={booking} compact />
            ))}
          </div>
        </div>
        <div className={softPanelClass}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-bold text-navy">Returns</h3>
            <span className="text-xs font-bold text-blue">{returns.length}</span>
          </div>
          {returns.length === 0 ? (
            <p className="text-sm leading-6 text-muted">No returns today.</p>
          ) : null}
          <div className="flex flex-col gap-3">
            {returns.map((booking) => (
              <BookingLine
                key={`return-${booking.id}`}
                desk={desk}
                booking={booking}
                compact
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Bookings({ desk }: { desk: AdminDesk }) {
  const waiting = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <section id="bookings" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Live operations"
        title="Bookings"
        detail="Track active requests and inspect the complete status history."
        count={desk.bookings.length}
      />
      <div className="rounded-2xl border border-[#fde3a7] bg-[#fffaf0] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h3 className="font-bold text-navy">Awaiting partner response</h3>
          <span className="rounded-full bg-[#fff0c7] px-2.5 py-1 text-xs font-bold text-[#a16207]">
            {waiting.length}
          </span>
        </div>
        {waiting.length === 0 ? (
          <p className="text-sm leading-6 text-muted">No request is waiting.</p>
        ) : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {waiting.map((booking) => (
            <article
              key={booking.id}
              className="rounded-xl border border-[#f4d791] bg-white p-3"
            >
              <BookingLine desk={desk} booking={booking} />
              <p className="mt-2 text-sm font-semibold text-[#a16207]">
                {booking.acceptBy
                  ? `Accept by ${kolkataLabel(booking.acceptBy)}`
                  : "Accept time is not set."}
              </p>
            </article>
          ))}
        </div>
      </div>
      <h3 className="mt-1 text-base font-bold text-navy">All bookings</h3>
      {desk.bookings.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No bookings yet.</p>
      ) : null}
      <div className="flex flex-col gap-2">
        {desk.bookings.map((booking) => (
          <details
            key={booking.id}
            className="group rounded-2xl border border-line bg-white open:border-sky-line open:bg-mist/40"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0 flex-1">
                <BookingLine desk={desk} booking={booking} />
              </div>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <ol className="mx-4 mb-4 flex flex-col gap-2 border-t border-line pt-4">
              {booking.history.map((event, index) => (
                <li
                  key={`${booking.id}-${index}`}
                  className="flex gap-3 text-sm leading-6 text-navy"
                >
                  <span className="mt-2 size-2 shrink-0 rounded-full bg-blue" />
                  <span>
                    {event.from ?? "Start"} → {event.to} · {kolkataLabel(event.at)}
                    {event.reason ? ` · ${event.reason}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}

function Cases({ desk }: { desk: AdminDesk }) {
  return (
    <section id="cases" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Case management"
        title="Incidents and disputes"
        detail="Review trip evidence and close open decisions."
        count={desk.cases.length}
      />
      {desk.cases.length === 0 ? (
        <div className={softPanelClass}>
          <p className="font-bold text-navy">No active cases</p>
          <p className="mt-1 text-sm leading-6 text-muted">
            Incidents and disputes will appear here.
          </p>
        </div>
      ) : null}
      {desk.cases.map((item) => (
        <CaseCard key={item.bookingId} desk={desk} item={item} />
      ))}
    </section>
  );
}

function CaseCard({ desk, item }: { desk: AdminDesk; item: DeskCase }) {
  const form = useForm();
  const booking = desk.bookings.find((row) => row.id === item.bookingId);
  return (
    <article className={`${softPanelClass} flex flex-col gap-4`}>
      <h3 className="text-lg font-bold text-navy">
        {booking ? vehicleName(desk, booking.vehicleId) : item.bookingId}
      </h3>
      {item.incident ? (
        <p className="text-[0.9375rem] leading-7 text-navy">
          {item.incident.kind} · {item.incident.outcome} ·{" "}
          {kolkataLabel(item.incident.at)}
          {item.incident.notes ? ` · ${item.incident.notes}` : ""}
        </p>
      ) : null}
      {item.dispute ? (
        <p className="text-[0.9375rem] leading-7 text-navy">
          Dispute {item.dispute.status}: {item.dispute.reason}
          {item.dispute.resolution ? ` · ${item.dispute.resolution}` : ""}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-white p-3">
        <div>
          <h4 className="text-base font-bold text-navy">Pickup</h4>
          <PhotoList urls={item.pickupPhotoUrls} />
          {item.incident?.photoUrl ? <PhotoList urls={[item.incident.photoUrl]} /> : null}
        </div>
        <div>
          <h4 className="text-base font-bold text-navy">Return and evidence</h4>
          <PhotoList
            urls={[...item.returnPhotoUrls, ...(item.dispute?.photoUrls ?? [])]}
          />
        </div>
      </div>
      {item.dispute?.status === "open" ? (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const submitter = event.nativeEvent.submitter;
            const data = new FormData(event.currentTarget);
            const outcome =
              submitter instanceof HTMLButtonElement
                ? submitter.value
                : String(data.get("outcome") ?? "");
            if (outcome !== "completed" && outcome !== "cancelled") return;
            void form.run(() =>
              decideDispute({
                bookingId: item.bookingId,
                outcome,
                resolution: String(data.get("resolution") ?? ""),
                amount: String(data.get("amount") ?? ""),
              }),
            );
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Decision
            <input className={inputClass} name="resolution" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Refund, rupees, if any
            <input className={inputClass} name="amount" inputMode="decimal" />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2">
            <button
              type="submit"
              name="outcome"
              value="completed"
              className={buttonClass}
              disabled={form.pending}
              aria-busy={form.pending}
            >
              Complete trip
            </button>
            <button
              type="submit"
              name="outcome"
              value="cancelled"
              className={quietClass}
              disabled={form.pending}
              aria-busy={form.pending}
            >
              Cancel trip
            </button>
          </div>
          <div className="sm:col-span-2">
            <FormNote error={form.error} note={form.note} />
          </div>
        </form>
      ) : null}
    </article>
  );
}

function PhotoList({ urls }: { urls: string[] }) {
  if (urls.length === 0)
    return <p className="text-[0.9375rem] leading-7 text-navy">No photos</p>;
  return (
    <div className="flex flex-col gap-2">
      {urls.map((url) => (
        // Signed private URLs expire. The public image loader must not rewrite them.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} src={url} alt="" className="w-full rounded-2xl" />
      ))}
    </div>
  );
}

function Refunds({ desk }: { desk: AdminDesk }) {
  const form = useForm();
  return (
    <section id="refunds" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Payments"
        title="Refunds"
        detail="Return all or part of a captured booking fee."
        count={desk.refunds.length}
      />
      {desk.refunds.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No refunds yet.</p>
      ) : null}
      <ul className="flex max-h-56 flex-col gap-2 overflow-y-auto">
        {desk.refunds.map((refund) => (
          <li
            key={refund.id}
            className="flex items-start justify-between gap-3 rounded-xl bg-mist p-3 text-sm leading-6 text-navy"
          >
            <span>{refund.reason}</span>
            <span className="shrink-0 font-bold">{formatPaise(refund.amountPaise)}</span>
          </li>
        ))}
      </ul>
      <form
        className={`${softPanelClass} grid gap-3 sm:grid-cols-2`}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void form.run(() =>
            refundBooking({
              bookingId: String(data.get("bookingId") ?? ""),
              reason: String(data.get("reason") ?? ""),
              amount: String(data.get("amount") ?? ""),
            }),
          );
        }}
      >
        <div className="sm:col-span-2">
          <BookingSelect desk={desk} />
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Reason
          <input className={inputClass} name="reason" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Amount, rupees. Leave blank for the rest of the fee.
          <input className={inputClass} name="amount" inputMode="decimal" />
        </label>
        <button
          type="submit"
          className={`${buttonClass} sm:col-span-2`}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          Refund
        </button>
        <div className="sm:col-span-2">
          <FormNote error={form.error} note={form.note} />
        </div>
      </form>
    </section>
  );
}

function Coupons({ desk }: { desk: AdminDesk }) {
  const form = useForm();
  return (
    <section id="coupons" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Customer recovery"
        title="Coupons"
        detail="Create a time-limited credit for a customer."
        count={desk.coupons.length}
      />
      {desk.coupons.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No coupons yet.</p>
      ) : null}
      <ul className="flex max-h-56 flex-col gap-2 overflow-y-auto">
        {desk.coupons.map((coupon) => (
          <li
            key={coupon.code}
            className="rounded-xl bg-mist p-3 text-sm leading-6 text-navy"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-bold text-blue">{coupon.code}</span>
              <span className="font-bold">{formatPaise(coupon.amountPaise)}</span>
            </div>
            <p className="mt-1 text-muted">
              {coupon.reason} · expires {kolkataLabel(coupon.expiresAt)}
            </p>
          </li>
        ))}
      </ul>
      <form
        className={`${softPanelClass} flex flex-col gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void form.run(() =>
            issueCoupon({
              customerId: String(data.get("customerId") ?? ""),
              amount: String(data.get("amount") ?? ""),
              reason: String(data.get("reason") ?? ""),
              expires: String(data.get("expires") ?? ""),
            }),
          );
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Customer id
          <input className={inputClass} name="customerId" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Amount, rupees
          <input className={inputClass} name="amount" inputMode="decimal" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Reason
          <input className={inputClass} name="reason" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Expiry date
          <input className={inputClass} type="date" name="expires" />
        </label>
        <button
          type="submit"
          className={buttonClass}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          Issue coupon
        </button>
        <FormNote error={form.error} note={form.note} />
      </form>
    </section>
  );
}

function SettingsForm({ settings }: { settings: DeskSettings }) {
  const form = useForm();
  return (
    <section id="settings" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Marketplace controls"
        title="Settings"
        detail="Changes apply to new activity across the platform."
      />
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const next = { ...settings, carsEnabled: data.get("carsEnabled") === "yes" };
          for (const rule of rules) {
            const parsed = Number(data.get(rule.key));
            if (!Number.isInteger(parsed)) {
              form.fail(`${rule.label} needs a whole number`);
              return;
            }
            Object.assign(next, { [rule.key]: parsed });
          }
          const days = String(data.get("documentWarnDays") ?? "")
            .split(",")
            .map((part) => Number(part.trim()))
            .filter((day) => Number.isInteger(day) && day > 0);
          if (days.length === 0) {
            form.fail("Add the document warning days");
            return;
          }
          next.documentWarnDays = days;
          void form.run(() => saveAdminSettings(next));
        }}
      >
        {settingsGroups.map((group) => (
          <fieldset key={group.title} className={`${softPanelClass} flex flex-col gap-4`}>
            <legend className="px-1 text-base font-bold text-navy">{group.title}</legend>
            <p className="-mt-2 text-sm leading-6 text-muted">{group.detail}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {group.rules.map((rule) => (
                <label
                  key={rule.key}
                  className="flex flex-col gap-1.5 text-sm font-semibold text-navy"
                >
                  {rule.label}
                  <input
                    className={inputClass}
                    name={rule.key}
                    defaultValue={String(settings[rule.key])}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <fieldset className={`${softPanelClass} grid gap-4 sm:grid-cols-2`}>
          <legend className="px-1 text-base font-bold text-navy">
            Availability and warnings
          </legend>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Document warning days
            <input
              className={inputClass}
              name="documentWarnDays"
              defaultValue={settings.documentWarnDays.join(", ")}
            />
            <span className="text-xs font-normal text-muted">
              Separate multiple reminders with commas.
            </span>
          </label>
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-white px-4 text-[0.9375rem] font-medium text-navy">
            <input
              type="checkbox"
              name="carsEnabled"
              value="yes"
              defaultChecked={settings.carsEnabled}
            />
            Cars can be booked
          </label>
        </fieldset>
        <button
          type="submit"
          className={`${buttonClass} sm:self-end sm:px-8`}
          disabled={form.pending}
          aria-busy={form.pending}
        >
          Save settings
        </button>
        <FormNote error={form.error} note={form.note} />
      </form>
    </section>
  );
}

function Reports({ desk }: { desk: AdminDesk }) {
  const report = desk.reports;
  return (
    <section id="reports" className="flex flex-col gap-4">
      <SectionHeading
        eyebrow="Performance"
        title="Reports"
        detail="Marketplace totals and downloadable records."
      />
      <Meter
        rows={report.bookings.map((row) => ({
          label: row.status,
          value: row.count,
        }))}
      />
      <ul className="grid grid-cols-2 gap-2">
        {report.bookings.map((row) => (
          <li
            key={row.status}
            className="flex items-center justify-between gap-2 rounded-xl bg-mist px-3 py-2 text-sm text-navy"
          >
            <span className="truncate">{row.status}</span>
            <span className="font-bold">{row.count}</span>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-2 gap-3">
        <div className={softPanelClass}>
          <p className="text-xs font-semibold text-muted">Revenue</p>
          <p className="mt-1 text-xl font-extrabold text-navy">
            {formatPaise(report.revenuePaise)}
          </p>
        </div>
        <div className={softPanelClass}>
          <p className="text-xs font-semibold text-muted">Cancellations</p>
          <p className="mt-1 text-xl font-extrabold text-navy">{report.cancellations}</p>
        </div>
      </div>
      <h3 className="text-lg font-bold text-navy">Top vehicles</h3>
      {report.topVehicles.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No finished trips yet.</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {report.topVehicles.map((row) => (
          <li key={row.vehicleId} className="text-[0.9375rem] leading-7 text-navy">
            {vehicleName(desk, row.vehicleId)} · {row.trips}{" "}
            {row.trips === 1 ? "trip" : "trips"} · {formatPaise(row.feePaise)}
          </li>
        ))}
      </ul>
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={quietClass}
          onClick={() =>
            download("bookings.csv", [
              ["id", "status", "vehicle", "pickup", "return", "booking fee paise"],
              ...desk.bookings.map((booking) => [
                booking.id,
                booking.status,
                vehicleName(desk, booking.vehicleId),
                booking.pickupAt,
                booking.returnAt,
                String(booking.bookingFeePaise),
              ]),
            ])
          }
        >
          Download bookings
        </button>
        <button
          type="button"
          className={quietClass}
          onClick={() =>
            download("revenue.csv", [["revenue paise"], [String(report.revenuePaise)]])
          }
        >
          Download revenue
        </button>
        <button
          type="button"
          className={quietClass}
          onClick={() =>
            download("cancellations.csv", [
              ["id", "vehicle", "booking fee paise"],
              ...desk.bookings
                .filter((booking) => booking.status === "CANCELLED")
                .map((booking) => [
                  booking.id,
                  vehicleName(desk, booking.vehicleId),
                  String(booking.bookingFeePaise),
                ]),
            ])
          }
        >
          Download cancellations
        </button>
        <button
          type="button"
          className={quietClass}
          onClick={() =>
            download("top-vehicles.csv", [
              ["vehicle", "trips", "booking fee paise"],
              ...report.topVehicles.map((row) => [
                vehicleName(desk, row.vehicleId),
                String(row.trips),
                String(row.feePaise),
              ]),
            ])
          }
        >
          Download top vehicles
        </button>
      </div>
    </section>
  );
}

function BookingSelect({ desk }: { desk: AdminDesk }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
      Booking
      <select
        className={inputClass}
        name="bookingId"
        defaultValue={desk.bookings[0]?.id ?? ""}
      >
        {desk.bookings.map((booking) => (
          <option key={booking.id} value={booking.id}>
            {vehicleName(desk, booking.vehicleId)} · {booking.status}
          </option>
        ))}
      </select>
    </label>
  );
}

function BookingLine({
  desk,
  booking,
  compact = false,
}: {
  desk: AdminDesk;
  booking: DeskBooking;
  compact?: boolean;
}) {
  return (
    <div className="min-w-0 text-[0.9375rem] leading-6 text-navy">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{vehicleName(desk, booking.vehicleId)}</span>
        <StatusPill status={booking.status} />
      </div>
      <p className={`${compact ? "mt-1 text-xs" : "mt-1.5 text-sm"} text-muted`}>
        {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
        {!compact ? ` · fee ${formatPaise(booking.bookingFeePaise)}` : ""}
      </p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone =
    status === "COMPLETED" || status === "RETURNED"
      ? "bg-ok-soft text-ok"
      : status === "INCIDENT" || status === "DISPUTED"
        ? "bg-[#fff0c7] text-[#a16207]"
        : status === "CANCELLED" || status === "REJECTED" || status === "NO_SHOW"
          ? "bg-[#fff1f2] text-[#9f1239]"
          : "bg-sky text-blue";
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${tone}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

function vehicleName(desk: AdminDesk, vehicleId: string): string {
  const vehicle = desk.vehicles.find((row) => row.id === vehicleId);
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle";
}

function download(name: string, rows: string[][]) {
  const csv = rows
    .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function useForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  return {
    error,
    note,
    pending,
    fail(message: string) {
      setError(message);
      setNote("");
    },
    async run(work: () => Promise<ActionResult>) {
      setPending(true);
      setError("");
      setNote("");
      try {
        const result = await work();
        setPending(false);
        if (!result.ok) setError(result.error);
        else {
          if (result.note) setNote(result.note);
          router.refresh();
        }
      } catch (caught) {
        setPending(false);
        setError(caught instanceof Error ? caught.message : "Request failed");
      }
    },
  };
}

function FormNote({ error, note }: { error: string; note: string }) {
  if (error)
    return (
      <p
        role="alert"
        className="rounded-xl bg-[#fff1f2] px-3 py-2 text-sm font-medium text-[#9f1239]"
      >
        {error}
      </p>
    );
  if (note)
    return (
      <p
        role="status"
        className="rounded-xl bg-ok-soft px-3 py-2 text-sm font-medium text-ok"
      >
        {note}
      </p>
    );
  return null;
}
