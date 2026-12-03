"use client";

import { useState } from "react";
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
import { Meter } from "./desk-frame";
import { formatPaise, kolkataLabel } from "../lib/when";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const quietClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[0.9375rem] font-semibold text-navy hover:border-sky-line disabled:opacity-60";
const inputClass = "w-full";

type RuleKey = Exclude<keyof DeskSettings, "carsEnabled" | "documentWarnDays">;

const rules: { key: RuleKey; label: string }[] = [
  { key: "bookingFeeBps", label: "Booking fee, basis points" },
  { key: "paymentHoldMinutes", label: "Payment hold, minutes" },
  { key: "partnerAcceptMinutes", label: "Partner accept, minutes" },
  { key: "bookingGapMinutes", label: "Gap between bookings, minutes" },
  {
    key: "fullRefundCancelHours",
    label: "Full refund when cancelled at least this many hours before pickup",
  },
  {
    key: "lateCancelKeepFeeBps",
    label: "Share of the fee kept on a late cancel, basis points",
  },
  { key: "noShowAfterHours", label: "No-show after this many hours" },
  {
    key: "freeDateChangeMinHours",
    label: "Free date change when at least this many hours before pickup",
  },
  { key: "freeDateChangeCount", label: "Free date changes" },
  { key: "breakdownCallMinutes", label: "Breakdown call, minutes" },
  { key: "breakdownFixHours", label: "Breakdown fix, hours" },
  { key: "deliveryFeePerKmPaise", label: "Delivery fee per kilometre, paise" },
  { key: "pickupReminderHours", label: "Pickup reminder, hours" },
  { key: "readyReplyMinutes", label: "Ready reply, minutes" },
  { key: "handoverPhotoMin", label: "Handover photos" },
  { key: "idDocumentRetentionDays", label: "ID document retention, days" },
];

export function AdminDeskView({ desk }: { desk: AdminDesk }) {
  return (
    <div className="flex flex-col gap-10">
      <Queue desk={desk} />
      <Today desk={desk} />
      <Bookings desk={desk} />
      <Cases desk={desk} />
      <Refunds desk={desk} />
      <Coupons desk={desk} />
      <SettingsForm settings={desk.settings} />
      <Audits desk={desk} />
      <Reports desk={desk} />
    </div>
  );
}

function Queue({ desk }: { desk: AdminDesk }) {
  const empty =
    desk.users.length +
      desk.partners.length +
      desk.pendingVehicles.length +
      desk.documents.length ===
    0;
  return (
    <section id="queue" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Verification queue</h2>
      {empty ? <p className="text-[0.9375rem] leading-7 text-navy">Nothing is waiting for review.</p> : null}
      {desk.users.map((user) => (
        <ReviewCard
          key={user.id}
          kind="users"
          id={user.id}
          title={user.name || user.phone || user.id}
          detail={`${user.role} · ${user.phone}`}
        />
      ))}
      {desk.partners.map((partner) => (
        <ReviewCard
          key={partner.id}
          kind="partners"
          id={partner.id}
          title={partner.shopName}
          detail="Shop"
        />
      ))}
      {desk.pendingVehicles.map((vehicle) => (
        <ReviewCard
          key={vehicle.id}
          kind="vehicles"
          id={vehicle.id}
          title={`${vehicle.brand} ${vehicle.model}`}
          detail={vehicle.registrationNumber ?? "Vehicle"}
        />
      ))}
      {desk.documents.map((document) => (
        <ReviewCard
          key={document.id}
          kind="documents"
          id={document.id}
          title={document.type}
          detail={`${document.ownerType} · expires ${kolkataLabel(document.expiresAt)}`}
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
}: {
  kind: string;
  id: string;
  title: string;
  detail: string;
}) {
  const form = useForm();
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const decision = String(data.get("decision") ?? "");
        if (decision !== "approve" && decision !== "reject") return;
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
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Reason
        <input className={inputClass} name="reason" />
      </label>
      <button
        type="submit"
        name="decision"
        value="approve"
        className={buttonClass}
        disabled={form.pending} aria-busy={form.pending}
      >
        Approve
      </button>
      <button
        type="submit"
        name="decision"
        value="reject"
        className={quietClass}
        disabled={form.pending} aria-busy={form.pending}
      >
        Reject
      </button>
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
    <section id="today" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Today</h2>
      <h3 className="text-lg font-bold text-navy">Pickups</h3>
      {pickups.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No pickups today.</p> : null}
      {pickups.map((booking) => (
        <BookingLine key={booking.id} desk={desk} booking={booking} />
      ))}
      <h3 className="text-lg font-bold text-navy">Returns</h3>
      {returns.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No returns today.</p> : null}
      {returns.map((booking) => (
        <BookingLine key={`return-${booking.id}`} desk={desk} booking={booking} />
      ))}
    </section>
  );
}

function Bookings({ desk }: { desk: AdminDesk }) {
  const waiting = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <section id="bookings" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Unanswered requests</h2>
      {waiting.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No request is waiting.</p> : null}
      {waiting.map((booking) => (
        <article key={booking.id} className="text-[0.9375rem] leading-7 text-navy">
          <BookingLine desk={desk} booking={booking} />
          <p>
            {booking.acceptBy
              ? `Accept by ${kolkataLabel(booking.acceptBy)}`
              : "Accept time is not set."}
          </p>
        </article>
      ))}
      <h2 className="text-xl font-extrabold tracking-tight text-navy">All bookings</h2>
      {desk.bookings.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No bookings yet.</p> : null}
      {desk.bookings.map((booking) => (
        <details key={booking.id} className="rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)]">
          <summary className="cursor-pointer text-lg">
            <BookingLine desk={desk} booking={booking} />
          </summary>
          <ol className="mt-3 flex flex-col gap-2">
            {booking.history.map((event, index) => (
              <li key={`${booking.id}-${index}`} className="text-[0.9375rem] leading-7 text-navy">
                {event.from ?? "Start"} → {event.to} · {kolkataLabel(event.at)}
                {event.reason ? ` · ${event.reason}` : ""}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}

function Cases({ desk }: { desk: AdminDesk }) {
  return (
    <section id="cases" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Incidents and disputes</h2>
      {desk.cases.length === 0 ? (
        <p className="text-[0.9375rem] leading-7 text-navy">No incidents or disputes.</p>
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
    <article className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-5">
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
      <div className="grid grid-cols-2 gap-3">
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
          className="flex flex-col gap-3"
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
          <button
            type="submit"
            name="outcome"
            value="completed"
            className={buttonClass}
            disabled={form.pending} aria-busy={form.pending}
          >
            Complete the trip
          </button>
          <button
            type="submit"
            name="outcome"
            value="cancelled"
            className={quietClass}
            disabled={form.pending} aria-busy={form.pending}
          >
            Cancel the trip
          </button>
          <FormNote error={form.error} note={form.note} />
        </form>
      ) : null}
    </article>
  );
}

function PhotoList({ urls }: { urls: string[] }) {
  if (urls.length === 0) return <p className="text-[0.9375rem] leading-7 text-navy">No photos</p>;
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
    <section id="refunds" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Refunds</h2>
      {desk.refunds.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No refunds yet.</p> : null}
      <ul className="flex flex-col gap-2">
        {desk.refunds.map((refund) => (
          <li key={refund.id} className="text-[0.9375rem] leading-7 text-navy">
            {formatPaise(refund.amountPaise)} · {refund.status} · {refund.reason}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-3"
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
        <BookingSelect desk={desk} />
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Reason
          <input className={inputClass} name="reason" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Amount, rupees. Leave blank for the rest of the fee.
          <input className={inputClass} name="amount" inputMode="decimal" />
        </label>
        <button type="submit" className={buttonClass} disabled={form.pending} aria-busy={form.pending}>
          Refund
        </button>
        <FormNote error={form.error} note={form.note} />
      </form>
    </section>
  );
}

function Coupons({ desk }: { desk: AdminDesk }) {
  const form = useForm();
  return (
    <section id="coupons" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Coupons</h2>
      {desk.coupons.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No coupons yet.</p> : null}
      <ul className="flex flex-col gap-2">
        {desk.coupons.map((coupon) => (
          <li key={coupon.code} className="text-[0.9375rem] leading-7 text-navy">
            {coupon.code} · {formatPaise(coupon.amountPaise)} · {coupon.reason} · expires{" "}
            {kolkataLabel(coupon.expiresAt)}
          </li>
        ))}
      </ul>
      <form
        className="flex flex-col gap-3"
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
        <button type="submit" className={buttonClass} disabled={form.pending} aria-busy={form.pending}>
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
    <section id="settings" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Settings</h2>
      <form
        className="flex flex-col gap-3"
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
        {rules.map((rule) => (
          <label key={rule.key} className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            {rule.label}
            <input
              className={inputClass}
              name={rule.key}
              defaultValue={String(settings[rule.key])}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Document warning days
          <input
            className={inputClass}
            name="documentWarnDays"
            defaultValue={settings.documentWarnDays.join(", ")}
          />
        </label>
        <label className="flex min-h-11 items-center gap-3 text-[0.9375rem] font-medium text-navy">
          <input
            type="checkbox"
            name="carsEnabled"
            value="yes"
            defaultChecked={settings.carsEnabled}
          />
          Cars can be booked
        </label>
        <button type="submit" className={buttonClass} disabled={form.pending} aria-busy={form.pending}>
          Save settings
        </button>
        <FormNote error={form.error} note={form.note} />
      </form>
    </section>
  );
}

function Audits({ desk }: { desk: AdminDesk }) {
  return (
    <section id="audit" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Audit log</h2>
      {desk.audits.length === 0 ? <p className="text-[0.9375rem] leading-7 text-navy">No admin actions yet.</p> : null}
      <ul className="flex flex-col gap-2">
        {desk.audits.map((audit, index) => (
          <li key={`${audit.at}-${index}`} className="text-[0.9375rem] leading-7 text-navy">
            {kolkataLabel(audit.at)} · {audit.action} · {audit.targetType}{" "}
            {audit.targetId}
            {audit.reason ? ` · ${audit.reason}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Reports({ desk }: { desk: AdminDesk }) {
  const report = desk.reports;
  return (
    <section id="reports" className="flex flex-col gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Reports</h2>
      <Meter
        rows={report.bookings.map((row) => ({
          label: row.status,
          value: row.count,
        }))}
      />
      <ul className="flex flex-col gap-2">
        {report.bookings.map((row) => (
          <li key={row.status} className="text-[0.9375rem] leading-7 text-navy">
            {row.status}: {row.count}
          </li>
        ))}
      </ul>
      <p className="text-[0.9375rem] leading-7 text-navy">Revenue {formatPaise(report.revenuePaise)}</p>
      <p className="text-[0.9375rem] leading-7 text-navy">Cancellations {report.cancellations}</p>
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

function BookingLine({ desk, booking }: { desk: AdminDesk; booking: DeskBooking }) {
  return (
    <p className="text-[0.9375rem] leading-7 text-navy">
      {vehicleName(desk, booking.vehicleId)} · {booking.status} ·{" "}
      {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)} · fee{" "}
      {formatPaise(booking.bookingFeePaise)}
    </p>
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
  if (error) return <p role="alert" className="rounded-xl bg-[#fff1f2] px-3 py-2 text-sm font-medium text-[#9f1239]">{error}</p>;
  if (note) return <p role="status" className="rounded-xl bg-ok-soft px-3 py-2 text-sm font-medium text-ok">{note}</p>;
  return null;
}
