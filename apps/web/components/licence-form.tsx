"use client";

import { useState } from "react";
import { presignUpload, saveLicence } from "../app/account/actions";
import { kolkataIso } from "../lib/when";

const buttonClass =
  "inline-flex min-h-14 items-center justify-center rounded-[10px] bg-blue px-5 text-lg font-semibold text-white disabled:opacity-60";
const inputClass = "min-h-14 rounded-2xl border border-navy/20 px-4 text-lg";

export function LicenceForm({ cars, consent }: { cars: boolean; consent: string }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const file = data.get("file");
        const expiresAt = kolkataIso(`${String(data.get("expires") ?? "")}T00:00`);
        const vehicleTypes = data.getAll("type").map(String);
        if (!(file instanceof File) || file.size === 0) {
          setError("Add the licence file");
          return;
        }
        if (!expiresAt) {
          setError("Add the expiry date");
          return;
        }
        if (vehicleTypes.length === 0) {
          setError("Choose the vehicle types on the licence");
          return;
        }
        if (data.get("consent") !== "yes") {
          setError("The licence needs your consent to be stored");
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
          });
          if (!sent.ok) {
            setPending(false);
            setError("The file did not upload");
            return;
          }
          const saved = await saveLicence({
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
      <label className="flex flex-col gap-1 text-lg">
        Licence file, JPEG, PNG, or PDF
        <input
          className={inputClass}
          type="file"
          name="file"
          accept="image/jpeg,image/png,application/pdf"
          required
        />
      </label>
      <label className="flex flex-col gap-1 text-lg">
        Valid until
        <input className={inputClass} type="date" name="expires" required />
      </label>
      <fieldset className="flex flex-col gap-2 text-lg">
        <legend>Vehicle types on the licence</legend>
        <label className="inline-flex min-h-12 items-center gap-3">
          <input type="checkbox" name="type" value="scooter" /> Scooty
        </label>
        <label className="inline-flex min-h-12 items-center gap-3">
          <input type="checkbox" name="type" value="bike" /> Bike
        </label>
        {cars ? (
          <label className="inline-flex min-h-12 items-center gap-3">
            <input type="checkbox" name="type" value="car" /> Car
          </label>
        ) : null}
      </fieldset>
      <label className="inline-flex min-h-12 items-center gap-3 text-lg">
        <input type="checkbox" name="consent" value="yes" required />
        {consent}
      </label>
      <button className={buttonClass} type="submit" disabled={pending || done}>
        {done ? "Licence sent" : pending ? "Uploading…" : "Send the licence"}
      </button>
      {done ? (
        <p className="text-lg leading-7 text-navy/80">
          It stays private until a reviewer approves it. You can book once it is approved
          and still valid on the return day.
        </p>
      ) : null}
      {error ? <p className="text-lg">{error}</p> : null}
    </form>
  );
}
