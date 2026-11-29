"use client";

import { useEffect, useState } from "react";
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
import { PinDrop } from "./result-map";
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
  "inline-flex min-h-14 items-center justify-center rounded-[10px] bg-blue px-5 text-lg font-semibold text-white disabled:opacity-60";
const quietClass =
  "inline-flex min-h-14 items-center justify-center rounded-[10px] border border-line px-5 text-lg font-semibold text-navy disabled:opacity-60";
const inputClass = "min-h-14 rounded-2xl border border-navy/20 px-4 text-lg";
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
    default:
      return <Requests desk={desk} />;
  }
}

function Requests({ desk }: { desk: Desk }) {
  const rows = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  return (
    <section id="requests" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-navy">New requests</h2>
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
        />
      ))}
    </section>
  );
}

function RequestCard({ booking, name }: { booking: DeskBooking; name: string }) {
  const form = useForm();
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-navy/15 p-4">
      <h3 className="text-xl font-semibold text-navy">{name}</h3>
      <p className="text-lg">
        {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
      </p>
      <Countdown acceptBy={booking.acceptBy} />
      <p className="text-lg">
        Booking fee {formatPaise(booking.bookingFeePaise)}. Collect{" "}
        {formatPaise(booking.partnerPayablePaise)} and deposit{" "}
        {formatPaise(booking.depositPaise)} at pickup.
      </p>
      <button
        type="button"
        className={buttonClass}
        disabled={form.pending}
        onClick={() => void form.run(() => acceptRequest(booking.id))}
      >
        Accept
      </button>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const reason = String(new FormData(event.currentTarget).get("reason") ?? "");
          void form.run(() => rejectRequest(booking.id, reason));
        }}
      >
        <label className="flex flex-col gap-1 text-lg">
          Reason if you reject
          <input className={inputClass} name="reason" />
        </label>
        <button type="submit" className={quietClass} disabled={form.pending}>
          Reject
        </button>
      </form>
      <FormNote error={form.error} />
    </article>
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
  if (!acceptBy) return <p className="text-lg">The accept time is not set yet.</p>;
  if (now === 0) return <p className="text-lg">Accept by {kolkataLabel(acceptBy)}.</p>;
  const left = new Date(acceptBy).getTime() - now;
  if (left <= 0) return <p className="text-lg">The accept time has passed.</p>;
  const minutes = Math.floor(left / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  return (
    <p className="text-lg">
      Accept by {kolkataLabel(acceptBy)}. {minutes}m {String(seconds).padStart(2, "0")}s
      left.
    </p>
  );
}

function Calendar({ desk }: { desk: Desk }) {
  return (
    <section id="calendar" className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold text-navy">Calendar</h2>
      {desk.bookings.length === 0 ? <p className="text-lg">No bookings yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {desk.bookings.map((booking) => (
          <li key={booking.id} className="text-lg">
            {vehicleName(desk, booking.vehicleId)} ·{" "}
            {statusLabel[booking.status] ?? booking.status} ·{" "}
            {kolkataLabel(booking.pickupAt)} to {kolkataLabel(booking.returnAt)}
          </li>
        ))}
      </ul>
      <h3 className="text-xl font-semibold text-navy">Blocked time</h3>
      {desk.blocks.length === 0 ? <p className="text-lg">No blocked time.</p> : null}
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
      <p className="text-lg">{label}</p>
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
    return <p className="text-lg">Add a vehicle before blocking time.</p>;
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
      <label className="flex flex-col gap-1 text-lg">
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
      <label className="flex flex-col gap-1 text-lg">
        From
        <input className={inputClass} type="datetime-local" name="from" required />
      </label>
      <label className="flex flex-col gap-1 text-lg">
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
  return (
    <section id="vehicles" className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold text-navy">Vehicles and prices</h2>
      <p className="text-lg">Saving a vehicle sends it back for review.</p>
      {desk.vehicles.map((vehicle) => (
        <VehicleForm
          key={vehicle.id}
          vehicle={vehicle}
          pickups={desk.pickups}
          cars={cars}
        />
      ))}
      <h3 className="text-xl font-semibold text-navy">Add a vehicle</h3>
      {desk.pickups.length === 0 ? (
        <p className="text-lg">Add a pickup point first.</p>
      ) : (
        <NewVehicle pickups={desk.pickups} cars={cars} />
      )}
    </section>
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
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-navy/15 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        void form.run(() =>
          saveVehicle({
            id: vehicle.id,
            photos: vehicle.photos,
            ...fieldsFrom(data, vehicle),
          }),
        );
      }}
    >
      <p className="text-lg">
        {vehicle.brand} {vehicle.model} · {vehicle.registrationNumber} · {vehicle.status}
        {vehicle.listed ? "" : " · not listed"}
      </p>
      <VehicleFields data={vehicle} pickups={pickups} cars={cars} />
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Save prices
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function NewVehicle({ pickups, cars }: { pickups: DeskPoint[]; cars: boolean }) {
  const form = useForm();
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
        const file = data.get("photo");
        if (!(file instanceof File) || file.size === 0) {
          form.fail("Add a photo");
          return;
        }
        void form.run(async () => {
          const key = await publishPhoto(file);
          return createVehicle({ id: "", photos: [key], ...fieldsFrom(data, blank) });
        });
      }}
    >
      <VehicleFields data={blank} pickups={pickups} cars={cars} />
      <label className="flex flex-col gap-1 text-lg">
        Photo, JPEG or PNG
        <input
          className={inputClass}
          type="file"
          name="photo"
          accept="image/jpeg,image/png"
        />
      </label>
      <button type="submit" className={buttonClass} disabled={form.pending}>
        Add vehicle
      </button>
      <FormNote error={form.error} />
    </form>
  );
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
  return (
    <>
      <label className="flex flex-col gap-1 text-lg">
        Pickup point
        <select
          className={inputClass}
          name="pickupPointId"
          defaultValue={data.pickupPointId}
        >
          {pickups.map((point) => (
            <option key={point.id} value={point.id}>
              {point.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Type
        <select className={inputClass} name="type" defaultValue={data.type}>
          <option value="scooter">Scooter</option>
          <option value="bike">Bike</option>
          {cars ? <option value="car">Car</option> : null}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Brand
        <input className={inputClass} name="brand" defaultValue={data.brand} />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Model
        <input className={inputClass} name="model" defaultValue={data.model} />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Registration
        <input
          className={inputClass}
          name="registrationNumber"
          defaultValue={data.registrationNumber}
        />
      </label>
      <Money name="hour" label="Price per hour, rupees" paise={data.pricePerHourPaise} />
      <Money name="day" label="Price per day, rupees" paise={data.pricePerDayPaise} />
      <Money name="week" label="Price per week, rupees" paise={data.pricePerWeekPaise} />
      <Money name="deposit" label="Deposit, rupees" paise={data.depositPaise} />
      <label className="flex flex-col gap-1 text-lg">
        Included kilometres per day
        <input
          className={inputClass}
          name="includedKmPerDay"
          inputMode="numeric"
          defaultValue={String(data.includedKmPerDay)}
        />
      </label>
      <Money
        name="extraKm"
        label="Extra kilometre, rupees"
        paise={data.extraKmRatePaise}
      />
      <Money
        name="lateFee"
        label="Late fee per hour, rupees"
        paise={data.lateFeePerHourPaise}
      />
      <label className="flex flex-col gap-1 text-lg">
        Fuel
        <select className={inputClass} name="fuelRule" defaultValue={data.fuelRule}>
          <option value="full_to_full">Full to full</option>
          <option value="same_level">Same level</option>
        </select>
      </label>
    </>
  );
}

function Money({ name, label, paise }: { name: string; label: string; paise: number }) {
  return (
    <label className="flex flex-col gap-1 text-lg">
      {label}
      <input
        className={inputClass}
        name={name}
        inputMode="decimal"
        defaultValue={rupeeInput(paise)}
      />
    </label>
  );
}

function Pickups({ desk }: { desk: Desk }) {
  return (
    <section id="pickups" className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold text-navy">Pickup points</h2>
      <p className="text-lg">
        Open the map and tap the spot where the customer collects the vehicle.
      </p>
      {desk.pickups.map((point) => (
        <PickupForm key={point.id} point={point} />
      ))}
      <h3 className="text-xl font-semibold text-navy">Add a pickup point</h3>
      <PickupForm />
    </section>
  );
}

function PickupForm({ point }: { point?: DeskPoint }) {
  const form = useForm();
  const open = point?.openingHours.find(
    (hour) => !hour.closed && hour.opens && hour.closes,
  );
  const [longitude, setLongitude] = useState(point?.longitude ?? 90.2667);
  const [latitude, setLatitude] = useState(point?.latitude ?? 26.4);
  const [placed, setPlaced] = useState(Boolean(point));
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-navy/15 p-4"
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
      <label className="flex flex-col gap-1 text-lg">
        Name
        <input className={inputClass} name="name" defaultValue={point?.name ?? ""} />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Address
        <input
          className={inputClass}
          name="address"
          defaultValue={point?.address ?? ""}
        />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Opens
        <input
          className={inputClass}
          name="opens"
          defaultValue={open?.opens ?? "09:00"}
        />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Closes
        <input
          className={inputClass}
          name="closes"
          defaultValue={open?.closes ?? "18:00"}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-lg">Closed days</legend>
        {days.map((label, day) => (
          <label key={label} className="flex min-h-12 items-center gap-3 text-lg">
            <input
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
      </fieldset>
      <PinDrop
        longitude={point?.longitude ?? 90.2667}
        latitude={point?.latitude ?? 26.4}
        onPick={(lng, lat) => {
          setLongitude(lng);
          setLatitude(lat);
          setPlaced(true);
        }}
      />
      <p className="text-lg">
        {placed
          ? `Pin ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
          : "The pin is not set yet."}
      </p>
      <button type="submit" className={buttonClass} disabled={form.pending}>
        {point ? "Save pickup point" : "Add pickup point"}
      </button>
      <FormNote error={form.error} />
    </form>
  );
}

function Documents({ desk, rentalConsent }: { desk: Desk; rentalConsent: string }) {
  return (
    <section id="documents" className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold text-navy">Documents</h2>
      {desk.documents.length === 0 ? (
        <p className="text-lg">No documents uploaded yet.</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {desk.documents.map((document) => (
          <li key={document.id} className="text-lg">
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
      <label className="flex flex-col gap-1 text-lg">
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
        <label className="flex flex-col gap-1 text-lg">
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
      <label className="flex flex-col gap-1 text-lg">
        Expiry date
        <input className={inputClass} type="date" name="expires" required />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        File, JPEG, PNG, or PDF
        <input
          className={inputClass}
          type="file"
          name="file"
          accept="image/jpeg,image/png,application/pdf"
        />
      </label>
      {type === "rental_licence" ? (
        <label className="flex min-h-12 items-center gap-3 text-lg">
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
      <h2 className="text-2xl font-semibold text-navy">Handover</h2>
      {rows.length === 0 ? (
        <p className="text-lg">No vehicle is waiting for handover.</p>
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
      className="flex flex-col gap-3 rounded-2xl border border-navy/15 p-4"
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
      <h3 className="text-xl font-semibold text-navy">{name}</h3>
      <p className="text-lg">
        Collect {formatPaise(booking.partnerPayablePaise)} and deposit{" "}
        {formatPaise(booking.depositPaise)}. These are the amounts locked on the booking.
      </p>
      <label className="flex min-h-12 items-center gap-3 text-lg">
        <input type="checkbox" name="licence" value="yes" />I saw the original driving
        licence
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Photos, at least {photoMin}, JPEG or PNG
        <input
          className={inputClass}
          type="file"
          name="photos"
          accept="image/jpeg,image/png"
          multiple
        />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Odometer, kilometres
        <input className={inputClass} name="odometer" inputMode="numeric" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Fuel
        <input className={inputClass} name="fuel" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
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
      <h2 className="text-2xl font-semibold text-navy">Return</h2>
      {rows.length === 0 ? <p className="text-lg">No vehicle is out on a trip.</p> : null}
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
      className="flex flex-col gap-3 rounded-2xl border border-navy/15 p-4"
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
      <h3 className="text-xl font-semibold text-navy">{name}</h3>
      <p className="text-lg">
        The customer accepts or disputes the bill after you record the return.
      </p>
      <label className="flex flex-col gap-1 text-lg">
        Photos, JPEG or PNG
        <input
          className={inputClass}
          type="file"
          name="photos"
          accept="image/jpeg,image/png"
          multiple
        />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Odometer, kilometres
        <input className={inputClass} name="odometer" inputMode="numeric" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Fuel
        <input className={inputClass} name="fuel" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Damage, if any
        <input className={inputClass} name="damage" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Damage amount, rupees
        <input className={inputClass} name="damageAmount" inputMode="decimal" />
      </label>
      <label className="flex flex-col gap-1 text-lg">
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
    <section id="earnings" className="flex flex-col gap-3">
      <h2 className="text-2xl font-semibold text-navy">Earnings</h2>
      <Meter
        rows={[
          {
            label: "Completed",
            value: earnings.completed.partnerPaise,
            text: formatPaise(earnings.completed.partnerPaise),
          },
          {
            label: "Open",
            value: earnings.open.partnerPaise,
            text: formatPaise(earnings.open.partnerPaise),
          },
          {
            label: "No-shows",
            value: earnings.noShow.commissionPaise,
            text: formatPaise(earnings.noShow.commissionPaise),
          },
        ]}
      />
      <Bucket
        title="Completed trips"
        text="Amount recorded for the shop, and the DriveKhom booking fee on those trips."
        bucket={earnings.completed}
        partner
      />
      <Bucket
        title="Open bookings"
        text="Locked amounts on trips that are not finished."
        bucket={earnings.open}
        partner
      />
      <Bucket
        title="No-shows"
        text="Booking fee kept. The shop amount is not counted."
        bucket={earnings.noShow}
        partner={false}
      />
    </section>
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
    <div>
      <h3 className="text-xl font-semibold text-navy">{title}</h3>
      <p className="text-lg">{text}</p>
      <p className="text-lg">
        {bucket.trips} {bucket.trips === 1 ? "trip" : "trips"}. Booking fee{" "}
        {formatPaise(bucket.commissionPaise)}
        {partner ? `. Shop amount ${formatPaise(bucket.partnerPaise)}` : ""}.
      </p>
    </div>
  );
}

function Reviews({ desk }: { desk: Desk }) {
  return (
    <section id="reviews" className="flex flex-col gap-3">
      <h2 className="text-2xl font-semibold text-navy">Reviews</h2>
      {desk.reviews.length === 0 ? <p className="text-lg">No reviews yet.</p> : null}
      <ul className="flex flex-col gap-3">
        {desk.reviews.map((review, index) => (
          <li key={`${review.vehicleId}-${index}`} className="text-lg">
            {vehicleName(desk, review.vehicleId)} · {review.rating} of 5
            {review.comment.trim() ? ` · ${review.comment}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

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
  return <p className="text-base text-navy/80">{error}</p>;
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
