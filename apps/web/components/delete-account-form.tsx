"use client";

import { useState } from "react";
import { deleteAccount } from "../app/account/actions";

const buttonClass =
  "inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-line bg-white px-4 text-sm font-semibold text-navy disabled:opacity-60 sm:w-fit";
const inputClass = "min-h-11 rounded-[10px] border border-line bg-white px-3 text-base";

export function DeleteAccountForm() {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-navy">Delete account</h2>
      <p className="text-sm leading-6 text-muted">
        This deletes the driving licence and, for a shop, the rental licence, plus those
        private files. It signs you out, removes login codes, and clears the push token.
        Your name becomes Deleted and the shop&apos;s vehicles come off the list. Bookings
        and payments stay. Vehicle papers stay: RC, permit, insurance, fitness, and the
        pollution certificate.
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError("");
          void deleteAccount(confirm).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setDone(true);
          });
        }}
      >
        <label className="flex flex-col gap-1.5 text-sm font-medium text-navy">
          Type delete my account
          <input
            className={inputClass}
            name="confirm"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="off"
          />
        </label>
        <button className={buttonClass} type="submit" disabled={pending || done}>
          {done ? "Account deleted" : pending ? "Deleting…" : "Delete account"}
        </button>
      </form>
      {done ? (
        <p className="text-sm text-navy">
          The account is deleted. Bookings and payments are still kept.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-[#9f1239]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
