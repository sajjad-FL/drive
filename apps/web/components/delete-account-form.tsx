"use client";

import { useState } from "react";
import { deleteAccount } from "../app/account/actions";

const PHRASE = "delete my account";

export function DeleteAccountForm() {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const ready = confirm.trim().toLowerCase() === PHRASE;

  return (
    <section className="danger-zone flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#ffe4e6] text-[#be123c]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold text-navy">Delete account</h2>
          <p className="text-sm text-muted">This cannot be undone.</p>
        </div>
      </div>
      <ul className="grid gap-2 text-sm leading-6 text-navy sm:grid-cols-2">
        <li className="rounded-xl bg-[#fff1f2] px-4 py-3">
          <span className="font-semibold text-[#9f1239]">Deleted: </span>
          the driving licence and, for a shop, the rental licence and their files. You are
          signed out, login codes and the push token are removed, your name becomes
          Deleted, and the shop&apos;s vehicles come off the list.
        </li>
        <li className="rounded-xl bg-mist px-4 py-3">
          <span className="font-semibold">Kept: </span>
          bookings and payments, and the vehicle papers: RC, permit, insurance, fitness,
          and the pollution certificate.
        </li>
      </ul>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          setPending(true);
          setError("");
          void deleteAccount(confirm.trim().toLowerCase()).then((result) => {
            setPending(false);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setDone(true);
          });
        }}
      >
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-navy">
          <span>
            Type <span className="font-mono font-bold">{PHRASE}</span> to confirm
          </span>
          <input
            name="confirm"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            autoComplete="off"
          />
        </label>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#be123c] px-5 text-sm font-semibold text-white hover:bg-[#9f1239] disabled:cursor-not-allowed disabled:opacity-40"
          type="submit"
          disabled={!ready || pending || done}
        >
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
