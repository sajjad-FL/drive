"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { presignUpload, saveLicence } from "../app/account/actions";
import { kolkataIso } from "../lib/when";

const TYPES = [
  { value: "scooter", label: "Scooty", art: "/art/pack/scooty-blue.webp" },
  { value: "bike", label: "Bike", art: "/art/pack/bike-blue.webp" },
  { value: "car", label: "Car", art: "/art/pack/car-white-suv.webp" },
];

const MAX_BYTES = 10 * 1024 * 1024;

export function LicenceForm({
  cars,
  consent,
  name: savedName,
  next,
}: {
  cars: boolean;
  consent: string;
  /** The name given before, if any. */
  name: string;
  /** The vehicle page the customer came from, to go back to the booking after the upload. */
  next?: string;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-[#e6f8ec] text-[#15803d]">
          <Glyph className="size-8">
            <path d="m5 12 5 5L20 7" />
          </Glyph>
        </span>
        <h2 className="text-xl font-extrabold tracking-tight">Licence sent</h2>
        <p className="max-w-sm text-[0.9375rem] leading-6 text-muted">
          It stays private while we check it. You can book once it is approved and still
          valid on the return day.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {next ? (
            <Link
              href={next}
              className="inline-flex min-h-11 items-center rounded-xl bg-blue px-5 text-sm font-bold text-white"
            >
              Back to your booking
            </Link>
          ) : null}
          <Link
            href="/account"
            className={`inline-flex min-h-11 items-center rounded-xl px-5 text-sm font-bold ${
              next ? "bg-sky text-blue" : "bg-blue text-white"
            }`}
          >
            Back to your account
          </Link>
          <Link
            href="/search"
            className="inline-flex min-h-11 items-center rounded-xl bg-sky px-5 text-sm font-bold text-blue"
          >
            Browse vehicles
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      // A fix to the form clears the last problem.
      onChange={() => setError("")}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const fullName = String(data.get("fullName") ?? "").trim();
        const expiresAt = kolkataIso(`${String(data.get("expires") ?? "")}T00:00`);
        const vehicleTypes = data.getAll("type").map(String);
        const problem =
          fullName.length < 2
            ? "Enter your name as it is on the licence"
            : !file
              ? "Add a photo or PDF of the licence"
              : file.size > MAX_BYTES
                ? "The file is over 10 MB. Try a smaller photo."
                : !expiresAt
                  ? "Add the date the licence is valid until"
                  : vehicleTypes.length === 0
                    ? "Choose the vehicles the licence covers"
                    : data.get("consent") !== "yes"
                      ? "Tick the box to let us store the licence"
                      : "";
        if (problem || !file || !expiresAt) {
          setError(problem);
          return;
        }
        setPending(true);
        setError("");
        void presignUpload({
          kind: "documents",
          contentType: file.type,
          byteLength: file.size,
        }).then(async (ticket) => {
          if (!ticket.ok || !ticket.data) {
            setPending(false);
            setError(ticket.ok ? "Unexpected upload response" : ticket.error);
            return;
          }
          const sent = await fetch(ticket.data.uploadUrl, {
            method: "PUT",
            headers: ticket.data.headers,
            body: file,
          }).catch(() => null);
          if (!sent?.ok) {
            setPending(false);
            setError("The file did not upload. Check your connection and try again.");
            return;
          }
          const saved = await saveLicence({
            fullName,
            fileKey: ticket.data.fileKey,
            contentType: file.type,
            expiresAt,
            vehicleTypes,
          });
          setPending(false);
          if (!saved.ok) setError(saved.error);
          else setDone(true);
        });
      }}
    >
      <Step number={1} title="Your name" hint="As it is printed on the licence.">
        <input
          name="fullName"
          defaultValue={savedName}
          autoComplete="name"
          placeholder="Full name"
          aria-label="Full name, as on the licence"
          className="w-full"
          maxLength={80}
        />
      </Step>

      <Step
        number={2}
        title="Licence photo"
        hint="The side with your photo and the dates. JPEG, PNG or PDF, up to 10 MB."
      >
        <label
          className={`group relative flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed px-4 py-6 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue ${
            file
              ? "border-[#86efac] bg-[#f0fdf4]"
              : "border-sky-line bg-mist hover:border-blue"
          }`}
        >
          <input
            className="sr-only"
            type="file"
            name="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <span
            className={`flex size-12 items-center justify-center rounded-2xl ${
              file
                ? "bg-[#22c55e] text-white"
                : "bg-white text-blue shadow-[0_6px_16px_rgba(9,38,91,0.08)]"
            }`}
          >
            <Glyph className="size-6">
              {file ? (
                <path d="m5 12 5 5L20 7" />
              ) : (
                <>
                  <path d="M12 16V4M7 9l5-5 5 5" />
                  <path d="M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3" />
                </>
              )}
            </Glyph>
          </span>
          {file ? (
            <>
              <span className="max-w-full truncate text-[0.9375rem] font-bold text-navy">
                {file.name}
              </span>
              <span className="text-xs text-muted">
                {(file.size / 1024 / 1024).toFixed(1)} MB · Tap to choose another
              </span>
            </>
          ) : (
            <>
              <span className="text-[0.9375rem] font-bold text-navy">
                Take a photo or choose a file
              </span>
              <span className="text-xs text-muted">
                Keep all four corners in the picture
              </span>
            </>
          )}
        </label>
      </Step>

      <Step number={3} title="Valid until" hint="The expiry date on the licence.">
        <input
          type="date"
          name="expires"
          min={today}
          aria-label="Licence valid until"
          className="w-full sm:max-w-xs"
        />
      </Step>

      <Step
        number={4}
        title="It covers"
        hint="Choose every kind of vehicle the licence allows."
      >
        <fieldset>
          <legend className="sr-only">Vehicles the licence covers</legend>
          <div className={`grid gap-2.5 ${cars ? "grid-cols-3" : "grid-cols-2"}`}>
            {TYPES.filter((type) => cars || type.value !== "car").map((type) => (
              <label
                key={type.value}
                className="relative flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-[1.5px] border-line bg-white px-2 pt-3 pb-2.5 text-sm font-bold text-navy has-checked:border-blue has-checked:bg-sky has-checked:text-blue has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue"
              >
                <input
                  type="checkbox"
                  name="type"
                  value={type.value}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full border-2 border-[#cbd5e1] bg-white text-white peer-checked:border-blue peer-checked:bg-blue"
                >
                  <Glyph className="size-3">
                    <path d="m5 12 5 5L20 7" />
                  </Glyph>
                </span>
                <Image
                  src={type.art}
                  alt=""
                  width={160}
                  height={120}
                  className="h-12 w-auto object-contain mix-blend-multiply sm:h-14"
                />
                {type.label}
              </label>
            ))}
          </div>
        </fieldset>
      </Step>

      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-mist p-4 text-sm leading-6 text-navy">
        <input type="checkbox" name="consent" value="yes" className="mt-1 shrink-0" />
        <span>{consent}</span>
      </label>

      {error ? (
        <p
          role="alert"
          className="-mt-2 rounded-xl bg-[#fff1f2] px-4 py-3 text-sm font-semibold text-[#9f1239]"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-5 text-base font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:brightness-110 disabled:opacity-60"
      >
        {pending ? "Uploading…" : "Send the licence"}
      </button>
    </form>
  );
}

function Step({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-2.5">
      <span
        aria-hidden="true"
        className="flex size-8 items-center justify-center rounded-full bg-sky text-sm font-extrabold text-blue"
      >
        {number}
      </span>
      <div className="flex flex-col">
        <p className="font-bold text-navy">{title}</p>
        <p className="text-[max(0.8125rem,12px)] text-muted">{hint}</p>
      </div>
      <div className="col-span-2 sm:col-start-2 sm:col-end-3">{children}</div>
    </div>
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
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
