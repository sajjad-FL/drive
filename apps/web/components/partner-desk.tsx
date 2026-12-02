"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { presignUpload } from "../app/account/actions";
import {
  acceptRequest,
  createVehicle,
  finishVehiclePhoto,
  handOver,
  recordReturn,
  rejectRequest,
  removeBlock,
  saveBlock,
  saveDocument,
  savePickup,
  saveVehicle,
  type ActionResult,
} from "../app/partner/actions";
import { Meter } from "./desk-frame";
import { LocationPicker } from "./result-map";
import type {
  Desk,
  DeskBooking,
  DeskPoint,
  DeskVehicle,
  MoneyBucket,
  PartnerView,
} from "../lib/partner-desk";
import {
  formatPaise,
  kolkataIso,
  kolkataLabel,
  rupeeInput,
  rupeesToPaise,
} from "../lib/when";

const buttonClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue px-5 text-[15px] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink disabled:opacity-60";
const quietClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white px-5 text-[15px] font-semibold text-navy hover:border-sky-line disabled:opacity-60";
const inputClass = "w-full";
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const papers: { value: string; label: string }[] = [
  { value: "rental_licence", label: "Rental licence" },
  { value: "rc", label: "Registration certificate" },
  { value: "permit", label: "Permit" },
  { value: "insurance", label: "Insurance" },
  { value: "fitness", label: "Fitness" },
  { value: "puc", label: "Pollution certificate" },
];

const statusLabel: Record<string, string> = {
  PAYMENT_PENDING: "Waiting for payment",
  REQUESTED: "New request",
  CONFIRMED: "Confirmed",
  ON_TRIP: "On trip",
  RETURNED: "Returned",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
  INCIDENT: "Incident",
  DISPUTED: "Disputed",
};

/** One section of the desk at a time, picked from the side menu. */
export function PartnerDesk({
  desk,
  cars,
  rentalConsent,
  view,
}: {
  desk: Desk;
  cars: boolean;
  rentalConsent: string;
  view: PartnerView;
}) {
  switch (view) {
    case "calendar":
      return <Calendar desk={desk} />;
    case "vehicles":
      return <Vehicles desk={desk} cars={cars} />;
    case "pickups":
      return <Pickups desk={desk} />;
    case "documents":
      return <Documents desk={desk} rentalConsent={rentalConsent} />;
    case "handover":
      return <Handovers desk={desk} />;
    case "returns":
      return <Returns desk={desk} />;
    case "earnings":
      return <Earnings earnings={desk.earnings} />;
    case "reviews":
      return <Reviews desk={desk} />;
    case "bookings":
      return <Bookings desk={desk} />;
    case "profile":
      return <StoreProfile desk={desk} />;
    default:
      return (
        <>
          <Requests desk={desk} />
          <RecentBookings desk={desk} />
        </>
      );
  }
}

function Requests({ desk }: { desk: Desk }) {
  const rows = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <section id="requests" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">New requests</h2>
        {rows.length > 0 ? (
          <span className="rounded-full bg-sky px-3 py-1 text-sm font-bold text-blue">
            {rows.length} waiting
          </span>
        ) : null}
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-mist px-6 py-10 text-center">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-blue shadow-[0_8px_20px_rgba(9,38,91,0.08)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-7"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 13h4l1.5 3h5L16 13h4" />
              <path d="M5.5 5h13L21 13v6H3v-6Z" />
            </svg>
          </span>
          <p className="text-lg font-bold text-navy">No new requests</p>
          <p className="max-w-sm text-sm leading-6 text-muted">
            {desk.vehicles.length === 0
              ? "List your first vehicle so customers can book it."
              : "When a customer books one of your vehicles, it shows up here for you to accept."}
          </p>
          {desk.vehicles.length === 0 ? (
            <Link
              href="/partner?view=vehicles"
              className="mt-1 inline-flex min-h-11 items-center rounded-xl bg-blue px-5 text-sm font-semibold text-white"
            >
              Add a vehicle
            </Link>
          ) : null}
        </div>
      ) : null}
      {rows.map((booking) => (
        <RequestCard
          key={booking.id}
          booking={booking}
          name={vehicleName(desk, booking.vehicleId)}
          type={desk.vehicles.find((v) => v.id === booking.vehicleId)?.type ?? "scooter"}
        />
      ))}
    </section>
  );
}

function RequestCard({
  booking,
  name,
  type,
}: {
  booking: DeskBooking;
  name: string;
  type: string;
}) {
  const form = useForm();
  const [rejecting, setRejecting] = useState(false);
  return (
    <article className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-5">
      <div className="flex items-start gap-3">
        <VehicleThumb type={type} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate text-base font-bold text-navy">{name}</h3>
            <StatusPill status={booking.status} />
          </div>
          <p className="text-xs font-semibold text-muted">{shortId(booking.id)}</p>
          <p className="flex items-center gap-1.5 text-sm text-navy">
            <CalendarGlyph />
            {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-mist p-3 text-center">
        <Money3 label="Collect" value={formatPaise(booking.partnerPayablePaise)} />
        <Money3 label="Deposit" value={formatPaise(booking.depositPaise)} />
        <Money3 label="Booking fee" value={formatPaise(booking.bookingFeePaise)} />
      </div>
      <Countdown acceptBy={booking.acceptBy} />
      {rejecting ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
            void form.run(() => rejectRequest(booking.id, reason));
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
            Reason for rejecting
            <input className={inputClass} name="reason" autoFocus />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={quietClass} onClick={() => setRejecting(false)}>
              Back
            </button>
            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#be123c] px-5 text-[15px] font-semibold text-white disabled:opacity-60"
              disabled={form.pending}
            >
              Reject
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={quietClass} onClick={() => setRejecting(true)}>
            Reject
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={form.pending}
            onClick={() => void form.run(() => acceptRequest(booking.id))}
          >
            Accept
          </button>
        </div>
      )}
      <FormNote error={form.error} />
    </article>
  );
}

function Money3({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col">
      <span className="text-[11px] font-semibold text-muted">{label}</span>
      <span className="text-sm font-extrabold text-navy">{value}</span>
    </span>
  );
}

function Countdown({ acceptBy }: { acceptBy?: string }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const start = window.setTimeout(() => setNow(Date.now()), 0);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, []);
  const pill = "flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold";
  if (!acceptBy) return <p className={`${pill} bg-mist text-muted`}>Accept time not set yet</p>;
  if (now === 0) return <p className={`${pill} bg-[#fff4dc] text-[#b45309]`}>Accept by {kolkataLabel(acceptBy)}</p>;
  const left = new Date(acceptBy).getTime() - now;
  if (left <= 0) return <p className={`${pill} bg-mist text-muted`}>Accept time has passed</p>;
  const minutes = Math.floor(left / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  return (
    <p className={`${pill} bg-[#fff4dc] text-[#b45309]`}>
      Accept by {kolkataLabel(acceptBy)} · {minutes}m {String(seconds).padStart(2, "0")}s left
    </p>
  );
}

function Calendar({ desk }: { desk: Desk }) {
  return (
    <section id="calendar" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Calendar</h2>
      {desk.bookings.length === 0 ? <p className="text-[15px] leading-7 text-navy">No bookings yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {desk.bookings.map((booking) => (
          <li key={booking.id} className="text-[15px] leading-7 text-navy">
            {vehicleName(desk, booking.vehicleId)} ·{" "}
            {statusLabel[booking.status] ?? booking.status} ·{" "}
            {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
          </li>
        ))}
      </ul>
      <h3 className="text-lg font-bold text-navy">Blocked time</h3>
      {desk.blocks.length === 0 ? <p className="text-[15px] leading-7 text-navy">No blocked time.</p> : null}
      {desk.blocks.map((block) => (
        <BlockRow
          key={block.id}
          label={`${vehicleName(desk, block.vehicleId)} · ${kolkataLabel(block.from)} to ${kolkataLabel(block.to)}`}
          onRemove={() => removeBlock(block.vehicleId, block.id)}
        />
      ))}
      <BlockForm desk={desk} />
    </section>
  );
}

function BlockRow({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => Promise<ActionResult>;
}) {
  const form = useForm();
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[15px] leading-7 text-navy">{label}</p>
      <button
        type="button"
        className={quietClass}
        disabled={form.pending}
        onClick={() => void form.run(onRemove)}
      >
        Remove block
      </button>
      <FormNote error={form.error} />
    </div>
  );
}

function BlockForm({ desk }: { desk: Desk }) {
  const form = useForm();
  if (desk.vehicles.length === 0)
    return <p className="text-[15px] leading-7 text-navy">Add a vehicle before blocking time.</p>;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void form.run(() =>
          saveBlock({
            vehicleId: String(data.get("vehicleId") ?? ""),
            from: String(data.get("from") ?? ""),
            to: String(data.get("to") ?? ""),
          }),
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Vehicle
        <select
          className={inputClass}
          name="vehicleId"
          defaultValue={desk.vehicles[0]?.id}
        >
          {desk.vehicles.map((vehicle) => (
            <option key={vehicle.id} value={vehicle.id}>
              {vehicle.brand} {vehicle.model}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        From
        <input className={inputClass} type="datetime-local" name="from" required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Until
        <input className={inputClass} type="datetime-local" name="to" required />
      </label>
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Block this time
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Vehicles({ desk, cars }: { desk: Desk; cars: boolean }) {
  const [kind, setKind] = useState("all");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(desk.vehicles.length === 0);
  const kinds = [
    { id: "all", label: "All" },
    ...(cars ? [{ id: "car", label: "Car" }] : []),
    { id: "bike", label: "Bike" },
    { id: "scooter", label: "Scooty" },
  ];
  const shown = kind === "all" ? desk.vehicles : desk.vehicles.filter((v) => v.type === kind);
  return (
    <div id="vehicles" className="flex flex-col gap-4">
      {desk.vehicles.length > 0 ? (
      <FilterTabs
        tabs={kinds.map((tab) => ({
          ...tab,
          count: tab.id === "all" ? desk.vehicles.length : desk.vehicles.filter((v) => v.type === tab.id).length,
        }))}
        value={kind}
        onChange={setKind}
      />
      ) : null}
      {shown.length === 0 && desk.vehicles.length > 0 ? (
        <p className="rounded-2xl bg-mist px-4 py-6 text-center text-sm text-muted">
          No vehicles of this type yet.
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {shown.map((vehicle) => {
          const open = editing === vehicle.id;
          return (
            <li
              key={vehicle.id}
              className="rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)]"
            >
              <div className="flex items-center gap-3 p-3 sm:p-4">
                <VehicleThumb type={vehicle.type} size="lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="truncate text-base font-bold text-navy">
                    {vehicle.brand} {vehicle.model}
                  </p>
                  <p className="text-xs font-semibold text-muted">{vehicle.registrationNumber}</p>
                  <p className="text-base font-extrabold text-navy">
                    {formatPaise(vehicle.pricePerDayPaise)}
                    <span className="text-xs font-medium text-muted"> / day</span>
                  </p>
                  <VehicleStatus vehicle={vehicle} />
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(open ? null : vehicle.id)}
                  className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy hover:bg-mist"
                >
                  {open ? "Close" : "Edit"}
                </button>
              </div>
              {open ? (
                <div className="border-t border-line p-4 sm:p-5">
                  <VehicleForm vehicle={vehicle} pickups={desk.pickups} cars={cars} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {desk.pickups.length === 0 ? (
        <ol className="flex flex-col gap-3">
          <li className="flex flex-col gap-3 rounded-2xl border border-sky-line bg-sky/40 p-4 sm:flex-row sm:items-center">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-white">
              1
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-bold text-navy">Add a pickup point</span>
              <span className="text-sm leading-6 text-muted">
                Every vehicle belongs to the spot where customers collect it. Add your shop
                first.
              </span>
            </span>
            <Link
              href="/partner?view=pickups"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-blue px-5 text-sm font-semibold text-white"
            >
              Add a pickup point
            </Link>
          </li>
          <li className="flex items-center gap-3 rounded-2xl border border-line bg-mist p-4 opacity-70">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-sm font-extrabold text-muted ring-1 ring-line">
              2
            </span>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-base font-bold text-navy">Add your vehicle</span>
              <span className="text-sm leading-6 text-muted">
                The vehicle form opens here once you have a pickup point.
              </span>
            </span>
          </li>
        </ol>
      ) : adding ? (
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_28px_rgba(9,38,91,0.08)] sm:p-6">
          <div className={`mb-3 items-center justify-between gap-3 ${desk.vehicles.length > 0 ? "flex" : "hidden"}`}>
            <h3 className="text-lg font-extrabold text-navy">Add a vehicle</h3>
            {desk.vehicles.length > 0 ? (
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy"
              >
                Cancel
              </button>
            ) : null}
          </div>
          <NewVehicle pickups={desk.pickups} cars={cars} />
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={buttonClass}>
          <PlusGlyph />
          Add new vehicle
        </button>
      )}
    </div>
  );
}

function VehicleStatus({ vehicle }: { vehicle: DeskVehicle }) {
  const [label, tone] =
    vehicle.status === "approved"
      ? vehicle.listed
        ? ["Available", "bg-ok-soft text-ok"]
        : ["Hidden", "bg-mist text-muted"]
      : vehicle.status === "rejected"
        ? ["Rejected", "bg-[#fff1f2] text-[#be123c]"]
        : ["In review", "bg-[#fff4dc] text-[#b45309]"];
  return (
    <span className={`w-fit rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>{label}</span>
  );
}

function VehicleForm({
  vehicle,
  pickups,
  cars,
}: {
  vehicle: DeskVehicle;
  pickups: DeskPoint[];
  cars: boolean;
}) {
  const form = useForm();
  const [saved, setSaved] = useState(vehicle.photos);
  const [files, setFiles] = useState<File[]>([]);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (saved.length + files.length === 0) {
          form.fail("Keep at least one photo");
          return;
        }
        void form.run(async () => {
          const added = await publishPhotos(files);
          return saveVehicle({
            id: vehicle.id,
            photos: [...saved, ...added],
            ...fieldsFrom(data, vehicle),
          });
        });
      }}
    >
      <PhotoPicker files={files} onFiles={setFiles} saved={saved} onSaved={setSaved} />
      <VehicleFields data={vehicle} pickups={pickups} cars={cars} />
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Save changes
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

const MAX_PHOTOS = 4;

/** Up to 4 photos: new files with previews, plus any already saved on the vehicle. */
function PhotoPicker({
  files,
  onFiles,
  saved = [],
  onSaved,
}: {
  files: File[];
  onFiles: (files: File[]) => void;
  saved?: string[];
  onSaved?: (keys: string[]) => void;
}) {
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    // Previews follow the chosen files; the old URLs are freed below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  const total = saved.length + files.length;
  const room = MAX_PHOTOS - total;

  const tile = "relative size-16 shrink-0 overflow-hidden rounded-xl";
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
        Photos <span className="font-semibold normal-case tracking-normal">· {total}/{MAX_PHOTOS}</span>
      </p>
      <ul className="flex flex-wrap gap-2">
        {saved.map((key, index) => (
          <li key={key} className={`${tile} flex items-center justify-center border border-line bg-mist`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 text-blue" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
              <rect x="3.5" y="5" width="17" height="14" rx="2" />
              <path d="m4 17 5-5 4 4 2-2 5 4" />
            </svg>
            <span className="sr-only">Saved photo {index + 1}</span>
            {index === 0 ? <CoverTag /> : null}
            {onSaved && total > 1 ? (
              <RemoveButton
                label={`Remove saved photo ${index + 1}`}
                onClick={() => onSaved(saved.filter((other) => other !== key))}
              />
            ) : null}
          </li>
        ))}
        {files.map((file, index) => (
          <li key={`${file.name}-${file.size}-${index}`} className={`${tile} border border-line bg-mist`}>
            {previews[index] ? (
              // A local preview of the chosen file; next/image cannot load blob URLs.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[index]} alt="" className="h-full w-full object-cover" />
            ) : null}
            {saved.length === 0 && index === 0 ? <CoverTag /> : null}
            <RemoveButton
              label={`Remove ${file.name}`}
              onClick={() => onFiles(files.filter((_, at) => at !== index))}
            />
          </li>
        ))}
        {room > 0 ? (
          <li>
            <label className={`${tile} flex cursor-pointer flex-col items-center justify-center gap-0.5 border-2 border-dashed border-sky-line bg-sky/40 text-blue hover:border-blue`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span className="text-[11px] font-bold">Add</span>
              <input
                type="file"
                accept="image/jpeg,image/png"
                multiple
                className="sr-only"
                onChange={(event) => {
                  const picked = Array.from(event.target.files ?? []).slice(0, room);
                  onFiles([...files, ...picked]);
                  event.target.value = "";
                }}
              />
            </label>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function CoverTag() {
  return (
    <span className="absolute inset-x-0 bottom-0 bg-navy/75 py-0.5 text-center text-[9px] font-bold tracking-wide text-white uppercase">
      Cover
    </span>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-white/95 text-navy shadow-[0_2px_6px_rgba(9,38,91,0.3)] hover:text-[#be123c]"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/** Uploads each photo in turn and returns the stored keys. */
async function publishPhotos(files: File[]): Promise<string[]> {
  const keys: string[] = [];
  for (const file of files) keys.push(await publishPhoto(file));
  return keys;
}

function NewVehicle({ pickups, cars }: { pickups: DeskPoint[]; cars: boolean }) {
  const form = useForm();
  const [files, setFiles] = useState<File[]>([]);
  const blank: DeskVehicle = {
    id: "",
    pickupPointId: pickups[0]?.id ?? "",
    type: "scooter",
    brand: "",
    model: "",
    registrationNumber: "",
    photos: [],
    pricePerHourPaise: 0,
    pricePerDayPaise: 0,
    pricePerWeekPaise: 0,
    depositPaise: 0,
    includedKmPerDay: 0,
    extraKmRatePaise: 0,
    lateFeePerHourPaise: 0,
    fuelRule: "full_to_full",
    status: "pending_review",
    listed: false,
  };
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (files.length === 0) {
          form.fail("Add at least one photo");
          return;
        }
        void form.run(async () => {
          const keys = await publishPhotos(files);
          return createVehicle({ id: "", photos: keys, ...fieldsFrom(data, blank) });
        });
      }}
    >
      <PhotoPicker files={files} onFiles={setFiles} />
      <VehicleFields data={blank} pickups={pickups} cars={cars} />
      <button type="submit" className={buttonClass} disabled={form.pending}>
        {form.pending
          ? files.length > 1
            ? `Uploading ${files.length} photos…`
            : "Saving…"
          : "Add vehicle"}
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

/** Suggestions per type. The dealer can change every one under the pricing chips. */
const PRESETS: Record<string, { km: number; extraKm: number; deposit: number }> = {
  scooter: { km: 100, extraKm: 3, deposit: 1000 },
  bike: { km: 150, extraKm: 4, deposit: 2000 },
  car: { km: 250, extraKm: 8, deposit: 5000 },
};

type Auto = { week: string; lateFee: string; km: string; extraKm: string };

const money = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Rent is day-wise: the hourly rate is saved equal to the day rate, so the API's
 * "cheaper of hours × hourly rate and the day rate" always charges whole days.
 * Suggestions: a week is 6 days, a late hour is a day / 8.
 */
function autoFields(type: string, day: string): Auto {
  const preset = PRESETS[type] ?? PRESETS.scooter!;
  const daily = Number(day);
  const ok = Number.isFinite(daily) && daily > 0;
  return {
    week: ok ? String(Math.round(daily * 6)) : "0",
    lateFee: ok ? String(Math.max(1, Math.round(daily / 8))) : "0",
    km: String(preset.km),
    extraKm: String(preset.extraKm),
  };
}

function VehicleFields({
  data,
  pickups,
  cars,
}: {
  data: DeskVehicle;
  pickups: DeskPoint[];
  cars: boolean;
}) {
  const isNew = data.id === "";
  const [type, setType] = useState(data.type || "scooter");
  const [day, setDay] = useState(isNew ? "" : rupeeInput(data.pricePerDayPaise));
  const [deposit, setDeposit] = useState(
    isNew ? String(PRESETS[data.type]?.deposit ?? 1000) : rupeeInput(data.depositPaise),
  );
  const [depositTouched, setDepositTouched] = useState(!isNew);
  const [own, setOwn] = useState<Partial<Auto>>(() => {
    if (isNew) return {};
    const saved: Auto = {
      week: rupeeInput(data.pricePerWeekPaise),
      lateFee: rupeeInput(data.lateFeePerHourPaise),
      km: String(data.includedKmPerDay),
      extraKm: rupeeInput(data.extraKmRatePaise),
    };
    // Keep a saved value only where it differs from what we would suggest.
    const suggested = autoFields(data.type, rupeeInput(data.pricePerDayPaise));
    const kept: Partial<Auto> = {};
    for (const key of Object.keys(saved) as (keyof Auto)[]) {
      if (Number(saved[key]) !== Number(suggested[key])) kept[key] = saved[key];
    }
    return kept;
  });
  const auto = autoFields(type, day);
  const value = (key: keyof Auto) => own[key] ?? auto[key];
  // Day-wise: an hour costs a full day, so a started day is charged as a day.
  const hour = Number(day) > 0 ? money(Number(day)) : "0";
  const [fuel, setFuel] = useState(data.fuelRule || "full_to_full");

  const types = [
    { id: "scooter", label: "Scooty" },
    { id: "bike", label: "Bike" },
    ...(cars ? [{ id: "car", label: "Car" }] : []),
  ];

  const priced = Number(day) > 0;
  const chips = [
    "Charged per day",
    ...(priced ? [`₹${value("week")}/week`] : []),
    `${value("km")} km/day free`,
    `₹${value("extraKm")}/extra km`,
    ...(priced ? [`₹${value("lateFee")}/late hr`] : []),
    fuel === "same_level" ? "Same fuel back" : "Full tank back",
  ];

  const priceBox = "min-h-13! w-full min-w-0 pt-4! pl-6! text-[15px] font-semibold";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Type</p>
        <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-xl bg-mist p-1">
          {types.map((option) => (
            <label
              key={option.id}
              className="flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-semibold text-muted has-checked:bg-white has-checked:text-blue has-checked:shadow-[0_1px_4px_rgba(9,38,91,0.12)]"
            >
              <input
                className="sr-only"
                type="radio"
                name="type"
                value={option.id}
                checked={type === option.id}
                onChange={() => {
                  setType(option.id);
                  if (!depositTouched) setDeposit(String(PRESETS[option.id]?.deposit ?? 1000));
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Details</p>
        <div className="grid grid-cols-2 gap-2">
          <input name="brand" defaultValue={data.brand} placeholder="Brand · Honda" aria-label="Brand" className="w-full min-w-0" required />
          <input name="model" defaultValue={data.model} placeholder="Model · Activa 6G" aria-label="Model" className="w-full min-w-0" required />
          <input
            name="registrationNumber"
            defaultValue={data.registrationNumber}
            placeholder="Registration · AS16 AB 1234"
            aria-label="Registration number"
            className="col-span-2 w-full uppercase placeholder:normal-case"
            required
          />
          {pickups.length > 1 ? (
            <select
              name="pickupPointId"
              defaultValue={data.pickupPointId}
              aria-label="Pickup point"
              className="col-span-2"
            >
              {pickups.map((point) => (
                <option key={point.id} value={point.id}>
                  Pickup: {point.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="col-span-2 flex items-center gap-1.5 text-xs text-muted">
              <PinGlyph className="size-3.5" />
              Pickup at <span className="font-semibold text-navy">{pickups[0]?.name ?? "—"}</span>
              <input type="hidden" name="pickupPointId" value={pickups[0]?.id ?? ""} />
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Rent and deposit</p>
        <div className="grid grid-cols-2 gap-2">
          <PriceBox label="Per day">
            <input
              name="day"
              inputMode="decimal"
              value={day}
              onChange={(event) => setDay(event.target.value)}
              placeholder="500"
              aria-label="Rent per day in rupees"
              className={priceBox}
              required
            />
          </PriceBox>
          <PriceBox label="Deposit">
            <input
              name="deposit"
              inputMode="decimal"
              value={deposit}
              onChange={(event) => {
                setDepositTouched(true);
                setDeposit(event.target.value);
              }}
              aria-label="Refundable deposit in rupees"
              className={priceBox}
            />
          </PriceBox>
        </div>
        <input type="hidden" name="hour" value={hour} />
        <details className="group mt-1">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px] font-semibold text-navy"
              >
                {chip}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-line bg-sky px-3 py-1.5 text-[13px] font-bold text-blue">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z" />
              </svg>
              <span className="group-open:hidden">Edit rates</span>
              <span className="hidden group-open:inline">Done</span>
            </span>
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(
              [
                ["week", "Per week ₹"],
                ["lateFee", "Late hour ₹"],
                ["km", "Km/day free"],
                ["extraKm", "Extra km ₹"],
              ] as [keyof Auto, string][]
            ).map(([key, label]) => (
              <label key={key} className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
                {label}
                <input
                  className="w-full min-w-0"
                  name={key === "km" ? "includedKmPerDay" : key}
                  inputMode={key === "km" ? "numeric" : "decimal"}
                  value={value(key)}
                  onChange={(event) => setOwn((prev) => ({ ...prev, [key]: event.target.value }))}
                />
              </label>
            ))}
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-muted">
              Fuel
              <select name="fuelRule" value={fuel} onChange={(event) => setFuel(event.target.value)}>
                <option value="full_to_full">Full tank</option>
                <option value="same_level">Same level</option>
              </select>
            </label>
            {Object.keys(own).length ? (
              <button
                type="button"
                onClick={() => setOwn({})}
                className="col-span-2 text-left text-xs font-semibold text-blue sm:col-span-3"
              >
                Reset to suggested values
              </button>
            ) : null}
          </div>
        </details>
      </div>
    </div>
  );
}

function PriceBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="relative block min-w-0">
      <span className="pointer-events-none absolute top-1 left-3 text-[10px] font-semibold text-muted">
        {label}
      </span>
      <span className="pointer-events-none absolute bottom-2.5 left-3 text-[15px] font-semibold text-navy">
        ₹
      </span>
      {children}
    </label>
  );
}

function Pickups({ desk }: { desk: Desk }) {
  const count = desk.pickups.length;
  return (
    <div id="pickups" className="flex flex-col gap-4">
      {count > 0 ? (
        <>
          <p className="text-sm font-bold text-muted">
            Saved ({count})
          </p>
          <ul className="flex flex-col gap-3">
            {desk.pickups.map((point) => (
              <li key={point.id}>
                <details className="group rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)] open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
                  <summary className="flex cursor-pointer list-none items-center gap-3 rounded-[20px] p-4 hover:bg-mist/60 sm:gap-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
                      <PinGlyph className="size-5" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-base font-bold text-navy">
                        {point.name || "Unnamed point"}
                      </span>
                      <span className="truncate text-sm text-muted">{point.address}</span>
                      <span className="text-xs font-semibold text-navy/70">
                        {hoursSummary(point)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-navy group-open:bg-mist">
                      <span className="group-open:hidden">Edit</span>
                      <span className="hidden group-open:inline">Close</span>
                    </span>
                  </summary>
                  <div className="border-t border-line p-4 sm:p-5">
                    <PickupForm point={point} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <details className="group rounded-[20px] border border-dashed border-sky-line bg-white/60 open:border-solid open:border-line open:bg-white open:shadow-[0_8px_28px_rgba(9,38,91,0.08)]">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-[20px] px-4 py-3 text-blue [&::-webkit-details-marker]:hidden">
              <span className="flex size-9 items-center justify-center rounded-xl bg-blue text-white">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              <span className="text-base font-bold">Add another pickup point</span>
            </summary>
            <div className="border-t border-line p-4 sm:p-5">
              <PickupForm />
            </div>
          </details>
        </>
      ) : (
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-6">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
              <PinGlyph className="size-5" />
            </span>
            <div className="flex flex-col">
              <h2 className="text-lg font-extrabold text-navy">Add your first pickup point</h2>
              <p className="text-sm text-muted">Needed before you can list a vehicle.</p>
            </div>
          </div>
          <PickupForm />
        </div>
      )}
    </div>
  );
}

function hoursSummary(point: DeskPoint): string {
  const open = point.openingHours.find((hour) => !hour.closed && hour.opens && hour.closes);
  const closed = point.openingHours
    .filter((hour) => hour.closed)
    .map((hour) => days[hour.day])
    .filter(Boolean);
  const hours = open ? `${open.opens}–${open.closes}` : "Hours not set";
  return closed.length ? `${hours} · Closed ${closed.join(", ")}` : `${hours} · Open every day`;
}

function PinGlyph({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

const fieldLabel = "flex flex-col gap-1.5 text-sm font-semibold text-navy";

function PickupForm({ point }: { point?: DeskPoint }) {
  const form = useForm();
  const open = point?.openingHours.find(
    (hour) => !hour.closed && hour.opens && hour.closes,
  );
  const [longitude, setLongitude] = useState(point?.longitude ?? 91.7362);
  const [latitude, setLatitude] = useState(point?.latitude ?? 26.1445);
  const [placed, setPlaced] = useState(Boolean(point));
  const address = useRef<HTMLInputElement>(null);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!placed) {
          form.fail("Drop a pin on the map");
          return;
        }
        const data = new FormData(event.currentTarget);
        const closedDays = data
          .getAll("closed")
          .map((day) => Number(day))
          .filter((day) => Number.isInteger(day));
        void form.run(() =>
          savePickup({
            ...(point ? { id: point.id } : {}),
            name: String(data.get("name") ?? ""),
            address: String(data.get("address") ?? ""),
            longitude,
            latitude,
            opens: String(data.get("opens") ?? ""),
            closes: String(data.get("closes") ?? ""),
            closedDays,
          }),
        );
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>
          Name
          <input
            name="name"
            defaultValue={point?.name ?? ""}
            placeholder="Main shop"
            required
          />
        </label>
        <label className={fieldLabel}>
          Address
          <input
            ref={address}
            name="address"
            defaultValue={point?.address ?? ""}
            placeholder="Filled in when you search or pick on the map"
            onInput={(event) => {
              event.currentTarget.dataset.typed = event.currentTarget.value ? "1" : "";
            }}
            required
          />
        </label>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-2xl bg-mist p-4">
        <legend className="sr-only">Opening hours</legend>
        <p aria-hidden="true" className="text-sm font-semibold text-navy">
          Opening hours
        </p>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
            Opens
            <input type="time" name="opens" defaultValue={open?.opens ?? "09:00"} required />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-muted">
            Closes
            <input type="time" name="closes" defaultValue={open?.closes ?? "18:00"} required />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-muted">Closed on (tap to mark)</p>
          <div className="flex flex-wrap gap-2">
            {days.map((label, day) => (
              <label
                key={label}
                className="inline-flex min-h-10 min-w-14 cursor-pointer items-center justify-center rounded-full border border-line bg-white px-3 text-sm font-semibold text-navy hover:border-sky-line has-checked:border-[#fda4af] has-checked:bg-[#fff1f2] has-checked:text-[#be123c] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
              >
                <input
                  className="sr-only"
                  type="checkbox"
                  name="closed"
                  value={day}
                  defaultChecked={point?.openingHours.some(
                    (hour) => hour.day === day && hour.closed,
                  )}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-navy">Location</p>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              placed ? "bg-[#e6f8ec] text-[#15803d]" : "bg-[#fff4dc] text-[#b45309]"
            }`}
          >
            <PinGlyph className="size-3.5" />
            {placed
              ? `Pin set · ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
              : "No pin yet"}
          </span>
        </div>
        <LocationPicker
          longitude={point?.longitude ?? 91.7362}
          latitude={point?.latitude ?? 26.1445}
          onPick={(lng, lat) => {
            setLongitude(lng);
            setLatitude(lat);
            setPlaced(true);
          }}
          onAddress={(text) => {
            const field = address.current;
            if (field && !field.dataset.typed) field.value = text;
          }}
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-end">
        <FormNote error={form.error} />
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-6 text-[15px] font-semibold text-white hover:bg-ink disabled:opacity-60"
          disabled={form.pending}
        >
          {form.pending ? "Saving…" : point ? "Save changes" : "Add pickup point"}
        </button>
      </div>
    </form>
  );
}

function Documents({ desk, rentalConsent }: { desk: Desk; rentalConsent: string }) {
  return (
    <section id="documents" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Documents</h2>
      {desk.documents.length === 0 ? (
        <p className="text-[15px] leading-7 text-navy">No documents uploaded yet.</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {desk.documents.map((document) => (
          <li key={document.id} className="text-[15px] leading-7 text-navy">
            {paperLabel(document.type)} ·{" "}
            {ownerName(desk, document.ownerType, document.ownerId)} ·{" "}
            {document.reviewStatus} · {expiryText(document.expiresAt, document.warning)}
          </li>
        ))}
      </ul>
      <DocumentForm desk={desk} rentalConsent={rentalConsent} />
    </section>
  );
}

function DocumentForm({ desk, rentalConsent }: { desk: Desk; rentalConsent: string }) {
  const form = useForm();
  const [type, setType] = useState("rental_licence");
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const file = data.get("file");
        const expiresAt = kolkataIso(`${String(data.get("expires") ?? "")}T00:00`);
        const chosen = String(data.get("type") ?? "");
        const vehicleId = String(data.get("vehicleId") ?? "");
        if (!(file instanceof File) || file.size === 0) {
          form.fail("Add the file");
          return;
        }
        if (!expiresAt) {
          form.fail("Add the expiry date");
          return;
        }
        if (chosen === "rental_licence" && data.get("consent") !== "yes") {
          form.fail("The document needs your consent to be stored");
          return;
        }
        void form.run(async () => {
          const fileKey = await putPrivate(file);
          return saveDocument({
            type: chosen,
            fileKey,
            contentType: file.type,
            expiresAt,
            ...(chosen === "rental_licence" ? {} : { vehicleId }),
          });
        });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Document
        <select
          className={inputClass}
          name="type"
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          {papers.map((paper) => (
            <option key={paper.value} value={paper.value}>
              {paper.label}
            </option>
          ))}
        </select>
      </label>
      {desk.vehicles.length > 0 ? (
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
          Vehicle, for a vehicle paper
          <select
            className={inputClass}
            name="vehicleId"
            defaultValue={desk.vehicles[0]?.id}
          >
            {desk.vehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.brand} {vehicle.model}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Expiry date
        <input className={inputClass} type="date" name="expires" required />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        File, JPEG, PNG, or PDF
        <input
          className={inputClass}
          type="file"
          name="file"
          accept="image/jpeg,image/png,application/pdf"
        />
      </label>
      {type === "rental_licence" ? (
        <label className="flex min-h-11 items-center gap-3 text-[15px] font-medium text-navy">
          <input type="checkbox" name="consent" value="yes" />
          {rentalConsent}
        </label>
      ) : null}
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Upload document
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Handovers({ desk }: { desk: Desk }) {
  const rows = desk.bookings.filter((booking) => booking.status === "CONFIRMED");
  return (
    <section id="handover" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Handover</h2>
      {rows.length === 0 ? (
        <p className="text-[15px] leading-7 text-navy">No vehicle is waiting for handover.</p>
      ) : null}
      {rows.map((booking) => (
        <HandoverForm
          key={booking.id}
          booking={booking}
          name={vehicleName(desk, booking.vehicleId)}
          photoMin={desk.handoverPhotoMin}
        />
      ))}
    </section>
  );
}

function HandoverForm({
  booking,
  name,
  photoMin,
}: {
  booking: DeskBooking;
  name: string;
  photoMin: number;
}) {
  const form = useForm();
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const files = data
          .getAll("photos")
          .filter((file): file is File => file instanceof File && file.size > 0);
        if (data.get("licence") !== "yes") {
          form.fail("Confirm that the original licence was seen");
          return;
        }
        if (files.length < photoMin) {
          form.fail(`Upload at least ${photoMin} photos`);
          return;
        }
        if (!/^\d{6}$/.test(String(data.get("otp") ?? ""))) {
          form.fail("Enter the 6-digit code");
          return;
        }
        void form.run(async () => {
          const photoKeys = [];
          for (const file of files) photoKeys.push(await putPrivate(file));
          return handOver({
            bookingId: booking.id,
            photoKeys,
            odometerKm: Number(data.get("odometer")),
            fuelNote: String(data.get("fuel") ?? ""),
            balancePaise: booking.partnerPayablePaise,
            depositPaise: booking.depositPaise,
            otp: String(data.get("otp") ?? ""),
          });
        });
      }}
    >
      <h3 className="text-lg font-bold text-navy">{name}</h3>
      <p className="text-[15px] leading-7 text-navy">
        Collect {formatPaise(booking.partnerPayablePaise)} and deposit{" "}
        {formatPaise(booking.depositPaise)}. These are the amounts locked on the booking.
      </p>
      <label className="flex min-h-11 items-center gap-3 text-[15px] font-medium text-navy">
        <input type="checkbox" name="licence" value="yes" />I saw the original driving
        licence
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Photos, at least {photoMin}, JPEG or PNG
        <input
          className={inputClass}
          type="file"
          name="photos"
          accept="image/jpeg,image/png"
          multiple
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Odometer, kilometres
        <input className={inputClass} name="odometer" inputMode="numeric" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Fuel
        <input className={inputClass} name="fuel" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Code from the customer
        <input
          className={inputClass}
          name="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
        />
      </label>
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Hand over
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Returns({ desk }: { desk: Desk }) {
  const rows = desk.bookings.filter((booking) => booking.status === "ON_TRIP");
  return (
    <section id="returns" className="flex flex-col gap-4">
      <h2 className="text-xl font-extrabold tracking-tight text-navy">Return</h2>
      {rows.length === 0 ? <p className="text-[15px] leading-7 text-navy">No vehicle is out on a trip.</p> : null}
      {rows.map((booking) => (
        <ReturnForm
          key={booking.id}
          booking={booking}
          name={vehicleName(desk, booking.vehicleId)}
        />
      ))}
    </section>
  );
}

function ReturnForm({ booking, name }: { booking: DeskBooking; name: string }) {
  const form = useForm();
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const files = data
          .getAll("photos")
          .filter((file): file is File => file instanceof File && file.size > 0);
        const damageFile = data.get("damagePhoto");
        const description = String(data.get("damage") ?? "").trim();
        if (files.length === 0) {
          form.fail("Add return photos");
          return;
        }
        void form.run(async () => {
          const photoKeys = [];
          for (const file of files) photoKeys.push(await putPrivate(file));
          const damage = [];
          if (description.length > 0) {
            const amount = rupeesToPaise(String(data.get("damageAmount") ?? ""));
            if (amount === null)
              return { ok: false as const, error: "Enter the damage amount in rupees" };
            if (!(damageFile instanceof File) || damageFile.size === 0) {
              return { ok: false as const, error: "Add a photo of the damage" };
            }
            damage.push({
              description,
              amountPaise: amount,
              photoKeys: [await putPrivate(damageFile)],
            });
          }
          return recordReturn({
            bookingId: booking.id,
            photoKeys,
            odometerKm: Number(data.get("odometer")),
            fuelNote: String(data.get("fuel") ?? ""),
            damage,
          });
        });
      }}
    >
      <h3 className="text-lg font-bold text-navy">{name}</h3>
      <p className="text-[15px] leading-7 text-navy">
        The customer accepts or disputes the bill after you record the return.
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Photos, JPEG or PNG
        <input
          className={inputClass}
          type="file"
          name="photos"
          accept="image/jpeg,image/png"
          multiple
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Odometer, kilometres
        <input className={inputClass} name="odometer" inputMode="numeric" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Fuel
        <input className={inputClass} name="fuel" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Damage, if any
        <input className={inputClass} name="damage" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Damage amount, rupees
        <input className={inputClass} name="damageAmount" inputMode="decimal" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-navy">
        Damage photo
        <input
          className={inputClass}
          type="file"
          name="damagePhoto"
          accept="image/jpeg,image/png"
        />
      </label>
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Record return
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Earnings({ earnings }: { earnings: Desk["earnings"] }) {
  return (
    <div id="earnings" className="flex flex-col gap-4">
      <div className="relative overflow-hidden rounded-[24px] bg-navy-deep p-6 text-white sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,rgba(34,197,94,0.35),transparent_45%),radial-gradient(circle_at_0%_120%,rgba(45,140,255,0.3),transparent_45%)]"
        />
        <div className="relative flex flex-col gap-1">
          <p className="text-sm font-semibold text-white/75">Total earnings</p>
          <p className="text-4xl font-extrabold tracking-tight">
            {formatPaise(earnings.completed.partnerPaise)}
          </p>
          <p className="text-sm text-white/75">
            From {earnings.completed.trips} completed {earnings.completed.trips === 1 ? "trip" : "trips"}
          </p>
        </div>
      </div>
      <Meter
        rows={[
          { label: "Completed", value: earnings.completed.partnerPaise, text: formatPaise(earnings.completed.partnerPaise) },
          { label: "Open", value: earnings.open.partnerPaise, text: formatPaise(earnings.open.partnerPaise) },
          { label: "No-shows (fee kept)", value: earnings.noShow.commissionPaise, text: formatPaise(earnings.noShow.commissionPaise) },
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Bucket title="Completed trips" text="Recorded for the shop." bucket={earnings.completed} partner />
        <Bucket title="Open bookings" text="Locked on unfinished trips." bucket={earnings.open} partner />
        <Bucket title="No-shows" text="Booking fee kept by Dwijo." bucket={earnings.noShow} partner={false} />
      </div>
    </div>
  );
}

function Bucket({
  title,
  text,
  bucket,
  partner,
}: {
  title: string;
  text: string;
  bucket: MoneyBucket;
  partner: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)]">
      <p className="text-sm font-bold text-navy">{title}</p>
      <p className="text-2xl font-extrabold tracking-tight text-navy">
        {formatPaise(partner ? bucket.partnerPaise : bucket.commissionPaise)}
      </p>
      <p className="text-xs text-muted">
        {bucket.trips} {bucket.trips === 1 ? "trip" : "trips"} · fee {formatPaise(bucket.commissionPaise)}
      </p>
      <p className="text-xs text-muted">{text}</p>
    </div>
  );
}

function Reviews({ desk }: { desk: Desk }) {
  const count = desk.reviews.length;
  const average = count ? desk.reviews.reduce((sum, r) => sum + r.rating, 0) / count : 0;
  const [filter, setFilter] = useState("all");
  const shown = filter === "comments" ? desk.reviews.filter((r) => r.comment.trim()) : desk.reviews;
  return (
    <div id="reviews" className="flex flex-col gap-4">
      <div className="grid gap-4 rounded-[22px] border border-line bg-white p-5 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8 sm:p-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-5xl font-extrabold tracking-tight text-navy">
            {count ? average.toFixed(1) : "—"}
          </p>
          <Stars value={Math.round(average)} />
          <p className="text-sm text-muted">
            {count} {count === 1 ? "review" : "reviews"}
          </p>
        </div>
        <ul className="flex flex-col gap-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const n = desk.reviews.filter((r) => r.rating === star).length;
            const pct = count ? Math.round((n / count) * 100) : 0;
            return (
              <li key={star} className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center gap-2 text-sm">
                <span className="font-semibold text-navy">
                  {star} <span className="text-star">★</span>
                </span>
                <span className="h-2 rounded-full bg-mist">
                  <span className="block h-2 rounded-full bg-star" style={{ width: `${pct}%` }} />
                </span>
                <span className="text-right text-muted">{pct}%</span>
              </li>
            );
          })}
        </ul>
      </div>
      {count ? (
        <FilterTabs
          tabs={[
            { id: "all", label: "All reviews", count },
            {
              id: "comments",
              label: "With comments",
              count: desk.reviews.filter((r) => r.comment.trim()).length,
            },
          ]}
          value={filter}
          onChange={setFilter}
        />
      ) : (
        <EmptyCard icon={<StarGlyph />} title="No reviews yet" text="Customers can review a trip after it is completed." />
      )}
      <ul className="flex flex-col gap-3">
        {shown.map((review, index) => (
          <li
            key={`${review.vehicleId}-${index}`}
            className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 shadow-[0_4px_16px_rgba(9,38,91,0.05)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-navy">{vehicleName(desk, review.vehicleId)}</span>
              <Stars value={review.rating} />
            </div>
            {review.comment.trim() ? (
              <p className="text-sm leading-6 text-navy/80">{review.comment}</p>
            ) : (
              <p className="text-sm text-muted">No comment.</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="text-base tracking-wide" aria-label={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= value ? "text-star" : "text-line"}>
          ★
        </span>
      ))}
    </span>
  );
}

/** Every booking for the shop, sorted into Upcoming, Ongoing, Completed and Other. */
function Bookings({ desk }: { desk: Desk }) {
  const [tab, setTab] = useState("all");
  const groups: Record<string, (b: DeskBooking) => boolean> = {
    all: () => true,
    upcoming: (b) => ["REQUESTED", "CONFIRMED", "PAYMENT_PENDING"].includes(b.status),
    ongoing: (b) => ["ON_TRIP", "RETURNED"].includes(b.status),
    completed: (b) => b.status === "COMPLETED",
    other: (b) =>
      !["REQUESTED", "CONFIRMED", "PAYMENT_PENDING", "ON_TRIP", "RETURNED", "COMPLETED"].includes(b.status),
  };
  const shown = desk.bookings
    .filter(groups[tab] ?? groups.all!)
    .sort((a, b) =>
      tab === "upcoming"
        ? Date.parse(a.pickupAt) - Date.parse(b.pickupAt)
        : Date.parse(b.pickupAt) - Date.parse(a.pickupAt),
    );
  const tabs = [
    { id: "all", label: "All" },
    { id: "upcoming", label: "Upcoming" },
    { id: "ongoing", label: "Ongoing" },
    { id: "completed", label: "Completed" },
    { id: "other", label: "Cancelled" },
  ].map((t) => ({ ...t, count: desk.bookings.filter(groups[t.id]!).length }));
  return (
    <div id="bookings" className="flex flex-col gap-4">
      <FilterTabs tabs={tabs} value={tab} onChange={setTab} />
      {shown.length === 0 ? (
        <EmptyCard
          icon={<CalendarGlyph big />}
          title="No bookings here"
          text="Bookings for your vehicles show up here as they come in."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((booking) => (
            <li key={booking.id}>
              <BookingRow desk={desk} booking={booking} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        <HubLink href="/partner?view=calendar" icon={<CalendarGlyph />} label="Availability" />
        <HubLink href="/partner?view=handover" icon={<KeyGlyph />} label="Hand over" />
        <HubLink href="/partner?view=returns" icon={<ReturnGlyph />} label="Take return" />
      </div>
    </div>
  );
}

/** Dashboard: the latest bookings that are not waiting for an answer. */
function RecentBookings({ desk }: { desk: Desk }) {
  const recent = desk.bookings
    .filter((b) => b.status !== "REQUESTED")
    .sort((a, b) => Date.parse(b.pickupAt) - Date.parse(a.pickupAt))
    .slice(0, 3);
  if (recent.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight text-navy">Recent bookings</h2>
        <Link href="/partner?view=bookings" className="text-sm font-bold text-blue">
          View all →
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {recent.map((booking) => (
          <li key={booking.id}>
            <BookingRow desk={desk} booking={booking} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function BookingRow({ desk, booking }: { desk: Desk; booking: DeskBooking }) {
  const vehicle = desk.vehicles.find((v) => v.id === booking.vehicleId);
  const next =
    booking.status === "REQUESTED"
      ? { href: "/partner", label: "Respond" }
      : booking.status === "CONFIRMED"
        ? { href: "/partner?view=handover", label: "Hand over" }
        : booking.status === "ON_TRIP"
          ? { href: "/partner?view=returns", label: "Take return" }
          : null;
  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-3 shadow-[0_4px_16px_rgba(9,38,91,0.05)] sm:p-4">
      <div className="flex items-start gap-3">
        <VehicleThumb type={vehicle?.type ?? "scooter"} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-base font-bold text-navy">{vehicleName(desk, booking.vehicleId)}</p>
            <StatusPill status={booking.status} />
          </div>
          <p className="text-xs font-semibold text-muted">{shortId(booking.id)}</p>
          <p className="flex items-center gap-1.5 text-sm text-navy">
            <CalendarGlyph />
            {dayRange(booking.pickupAt, booking.returnAt)}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-lg font-extrabold text-navy">
          {formatPaise(booking.partnerPayablePaise)}
          <span className="ml-1 text-xs font-medium text-muted">to collect</span>
        </p>
        {next ? (
          <Link
            href={next.href}
            className="inline-flex min-h-9 items-center rounded-lg bg-sky px-3 text-sm font-bold text-blue hover:bg-blue hover:text-white"
          >
            {next.label} →
          </Link>
        ) : null}
      </div>
    </article>
  );
}

/** Store profile hub: the shop card and every setup page with its state. */
function StoreProfile({ desk }: { desk: Desk }) {
  const docsDue = desk.documents.filter((d) => d.warning !== "ok").length;
  const approved = desk.documents.length > 0 && desk.documents.every((d) => d.reviewStatus === "approved");
  const rows = [
    {
      href: "/partner?view=pickups",
      icon: <PinGlyph className="size-5" />,
      label: "Pickup points",
      note: `${desk.pickups.length} saved`,
    },
    {
      href: "/partner?view=documents",
      icon: <FileGlyph />,
      label: "Documents",
      note: docsDue ? `${docsDue} need attention` : `${desk.documents.length} uploaded`,
      warn: docsDue > 0,
    },
    {
      href: "/partner?view=reviews",
      icon: <StarGlyph />,
      label: "Reviews and ratings",
      note: `${desk.reviews.length} reviews`,
    },
    { href: "/partner?view=settings", icon: <GearGlyph />, label: "Settings", note: "Account and deletion" },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-[0_8px_28px_rgba(9,38,91,0.06)]">
        <div className="h-28 bg-linear-to-br from-[#0b2a6b] via-[#0a4fd0] to-[#2d8cff] sm:h-36" />
        <div className="relative flex flex-col gap-2 px-5 pt-11 pb-5">
          <span className="absolute -top-9 left-5 flex size-[72px] items-center justify-center rounded-[22px] border-4 border-white bg-sky text-blue shadow-[0_10px_24px_rgba(9,38,91,0.18)]">
            <StoreGlyph />
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy">{desk.shopName}</h1>
          <span
            className={`w-fit rounded-full px-2.5 py-1 text-xs font-bold ${
              approved ? "bg-ok-soft text-ok" : "bg-[#fff4dc] text-[#b45309]"
            }`}
          >
            {approved ? "Verified dealer" : "Verification in progress"}
          </span>
          {desk.pickups[0] ? (
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <PinGlyph className="size-4" />
              {desk.pickups[0].address}
            </p>
          ) : null}
        </div>
      </div>
      <ul className="overflow-hidden rounded-[20px] border border-line bg-white shadow-[0_4px_16px_rgba(9,38,91,0.05)]">
        {rows.map((row) => (
          <li key={row.href} className="border-b border-line last:border-0">
            <Link href={row.href} className="flex min-h-16 items-center gap-3 px-4 hover:bg-mist">
              <span className="flex size-10 items-center justify-center rounded-xl bg-sky text-blue">{row.icon}</span>
              <span className="flex flex-1 flex-col">
                <span className="text-[15px] font-bold text-navy">{row.label}</span>
                <span className={`text-xs ${row.warn ? "font-semibold text-[#b45309]" : "text-muted"}`}>{row.note}</span>
              </span>
              <span className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FilterTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div role="tablist" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => {
        const on = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(tab.id)}
            className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold ${
              on
                ? "border-blue bg-blue text-white shadow-[0_6px_14px_-6px_rgba(7,85,232,0.7)]"
                : "border-line bg-white text-navy hover:border-sky-line"
            }`}
          >
            {tab.label}
            {tab.count != null ? (
              <span className={`text-xs ${on ? "text-white/80" : "text-muted"}`}>({tab.count})</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function HubLink({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-navy hover:border-sky-line"
    >
      <span className="text-blue">{icon}</span>
      {label}
      <span className="ml-auto text-muted">›</span>
    </Link>
  );
}

function EmptyCard({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl bg-mist px-6 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-blue shadow-[0_8px_20px_rgba(9,38,91,0.08)]">
        {icon}
      </span>
      <p className="text-base font-bold text-navy">{title}</p>
      <p className="max-w-sm text-sm leading-6 text-muted">{text}</p>
    </div>
  );
}

const ART: Record<string, string> = {
  car: "/art/pack/car-white-suv.webp",
  bike: "/art/pack/bike-blue.webp",
  scooter: "/art/pack/scooty-blue.webp",
};

function VehicleThumb({ type, size = "md" }: { type: string; size?: "md" | "lg" }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-linear-to-br from-[#eef4ff] to-white ring-1 ring-line ${
        size === "lg" ? "h-20 w-24" : "h-16 w-20"
      }`}
    >
      <Image
        src={ART[type] ?? ART.scooter!}
        alt=""
        width={160}
        height={120}
        sizes="6rem"
        className="h-full w-full object-contain p-1 mix-blend-multiply"
      />
    </span>
  );
}

const PILL: Record<string, string> = {
  REQUESTED: "bg-sky text-blue",
  PAYMENT_PENDING: "bg-[#fff4dc] text-[#b45309]",
  CONFIRMED: "bg-ok-soft text-ok",
  ON_TRIP: "bg-[#fff4dc] text-[#b45309]",
  RETURNED: "bg-[#e3f8f4] text-[#0f766e]",
  COMPLETED: "bg-[#e6f8ec] text-[#15803d]",
  NO_SHOW: "bg-[#fff1f2] text-[#be123c]",
  INCIDENT: "bg-[#fff1f2] text-[#be123c]",
  DISPUTED: "bg-[#fff1f2] text-[#be123c]",
};

function StatusPill({ status }: { status: string }) {
  const label = status === "ON_TRIP" ? "In progress" : (statusLabel[status] ?? status);
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${PILL[status] ?? "bg-mist text-muted"}`}>
      {label}
    </span>
  );
}

function shortId(id: string): string {
  return `#${id.slice(-6).toUpperCase()}`;
}

const shortDay = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

function dayRange(from: string, to: string): string {
  const hours = (Date.parse(to) - Date.parse(from)) / 3_600_000;
  const span = Math.max(1, Math.round(hours / 24));
  return `${shortDay.format(new Date(from))} – ${shortDay.format(new Date(to))} (${span} ${span === 1 ? "day" : "days"})`;
}

function Glyph({ children, className = "size-4" }: { children: ReactNode; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const CalendarGlyph = ({ big = false }: { big?: boolean }) => (
  <Glyph className={big ? "size-7" : "size-4 text-muted"}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Glyph>
);
const KeyGlyph = () => (
  <Glyph className="size-5">
    <circle cx="8" cy="15" r="4" />
    <path d="m10.9 12.1 8.6-8.6M16 7l2.5 2.5M14 9l2 2" />
  </Glyph>
);
const ReturnGlyph = () => (
  <Glyph className="size-5">
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Glyph>
);
const StarGlyph = () => (
  <Glyph className="size-5">
    <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 3 1-6.2L3 9.7l6.2-.9z" />
  </Glyph>
);
const FileGlyph = () => (
  <Glyph className="size-5">
    <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Glyph>
);
const GearGlyph = () => (
  <Glyph className="size-5">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
  </Glyph>
);
const StoreGlyph = () => (
  <Glyph className="size-8">
    <path d="M3 9 5 4h14l2 5" />
    <path d="M4 9v11h16V9" />
    <path d="M3 9h18M9 20v-6h6v6" />
  </Glyph>
);
const PlusGlyph = () => (
  <Glyph className="size-5">
    <path d="M12 5v14M5 12h14" />
  </Glyph>
);

function useForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  return {
    error,
    pending,
    fail(message: string) {
      setError(message);
    },
    async run(work: () => Promise<ActionResult>) {
      setPending(true);
      setError("");
      try {
        const result = await work();
        setPending(false);
        if (!result.ok) setError(result.error);
        else router.refresh();
      } catch (caught) {
        setPending(false);
        setError(caught instanceof Error ? caught.message : "Request failed");
      }
    },
  };
}

function FormNote({ error }: { error: string }) {
  if (!error) return null;
  return <p role="alert" className="rounded-xl bg-[#fff1f2] px-3 py-2 text-sm font-medium text-[#9f1239]">{error}</p>;
}

function fieldsFrom(data: FormData, fallback: DeskVehicle) {
  const included = Number(data.get("includedKmPerDay"));
  return {
    pickupPointId: String(data.get("pickupPointId") ?? fallback.pickupPointId),
    type: String(data.get("type") ?? fallback.type),
    brand: String(data.get("brand") ?? fallback.brand),
    model: String(data.get("model") ?? fallback.model),
    registrationNumber: String(
      data.get("registrationNumber") ?? fallback.registrationNumber,
    ),
    fuelRule: String(data.get("fuelRule") ?? fallback.fuelRule),
    includedKmPerDay: Number.isInteger(included) ? included : fallback.includedKmPerDay,
    hour: String(data.get("hour") ?? ""),
    day: String(data.get("day") ?? ""),
    week: String(data.get("week") ?? ""),
    deposit: String(data.get("deposit") ?? ""),
    extraKm: String(data.get("extraKm") ?? ""),
    lateFee: String(data.get("lateFee") ?? ""),
  };
}

function vehicleName(desk: Desk, vehicleId: string): string {
  const vehicle = desk.vehicles.find((row) => row.id === vehicleId);
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : "Vehicle";
}

function ownerName(desk: Desk, ownerType: string, ownerId: string): string {
  if (ownerType === "vehicle") return vehicleName(desk, ownerId);
  return "Shop";
}

function paperLabel(type: string): string {
  return papers.find((paper) => paper.value === type)?.label ?? type;
}

function expiryText(expiresAt: string, warning: "ok" | "soon" | "expired"): string {
  const when = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  }).format(new Date(expiresAt));
  if (warning === "expired") return `Expired on ${when}`;
  if (warning === "soon") return `Expires on ${when}. Renew it soon`;
  return `Expires on ${when}`;
}

async function putPrivate(file: File): Promise<string> {
  if (
    file.type !== "image/jpeg" &&
    file.type !== "image/png" &&
    file.type !== "application/pdf"
  ) {
    throw new Error("Use a JPEG, PNG, or PDF");
  }
  const ticket = await presignUpload({
    kind: "documents",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.ok ? "Unexpected upload response" : ticket.error);
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) throw new Error("The file did not upload");
  return ticket.data.fileKey;
}

async function publishPhoto(file: File): Promise<string> {
  if (file.type !== "image/jpeg" && file.type !== "image/png") {
    throw new Error("Use a JPEG or PNG photo");
  }
  const ticket = await presignUpload({
    kind: "photos",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.ok ? "Unexpected upload response" : ticket.error);
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) throw new Error("The photo did not upload");
  const finished = await finishVehiclePhoto({
    fileKey: ticket.data.fileKey,
    contentType: file.type,
  });
  if (!finished.ok) throw new Error(finished.error);
  return finished.key;
}
