import Link from "next/link";
import type { ReactNode } from "react";
import type { Desk } from "../lib/partner-desk";

/**
 * What a dealer sees until an admin approves the shop. Nothing on the desk works
 * before that, so this replaces it with where the shop stands and what comes next.
 */
export function ShopWaiting({
  shopName,
  status,
  signOut,
}: {
  shopName: string;
  status: Desk["shopStatus"];
  signOut: ReactNode;
}) {
  const waiting = status === "pending";
  const copy = waiting
    ? {
        badge: "Waiting for approval",
        title: "Your dealer request is being reviewed",
        text: "Thanks for registering with Dwijo. Our team checks every shop before it goes live, so customers only book from shops they can trust.",
      }
    : status === "suspended"
      ? {
          badge: "Shop paused",
          title: "Your shop is paused",
          text: "Your shop is not taking bookings right now. Our team will contact you about what to do next.",
        }
      : {
          badge: "Not approved",
          title: "Your dealer request was not approved",
          text: "We could not approve your shop this time. Our team will contact you to explain why and how to apply again.",
        };

  const steps = [
    { title: "Account created", text: "Your dealer account and shop name are saved.", state: "done" },
    {
      title: "Dwijo checks your shop",
      text: "We'll message you on WhatsApp for your shop and vehicle papers, then approve your shop.",
      state: waiting ? "now" : "stopped",
    },
    {
      title: "Start renting",
      text: "Add your vehicles and pickup points, then take bookings from customers.",
      state: "later",
    },
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5 py-2 sm:py-8">
      <section className="overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_24px_60px_-24px_rgba(9,38,91,0.3)]">
        <div
          className={`relative flex flex-col items-center gap-4 px-6 pt-10 pb-8 text-center ${
            waiting
              ? "bg-linear-to-b from-[#fff8e6] to-white"
              : "bg-linear-to-b from-[#fff1f2] to-white"
          }`}
        >
          <span
            className={`relative flex size-20 items-center justify-center rounded-[26px] shadow-[0_14px_30px_-10px_rgba(180,83,9,0.45)] ${
              waiting ? "bg-[#f59e0b] text-white" : "bg-[#e11d48] text-white"
            }`}
          >
            {waiting ? (
              <>
                <span
                  aria-hidden="true"
                  className="absolute inset-0 animate-ping rounded-[26px] bg-[#f59e0b]/30 [animation-duration:2.4s]"
                />
                <Glyph className="relative size-10">
                  <path d="M6 3h12M6 21h12" />
                  <path d="M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />
                </Glyph>
              </>
            ) : (
              <Glyph className="size-10">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7.5v5.5M12 16.5h.01" />
              </Glyph>
            )}
          </span>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase ${
              waiting ? "bg-[#fff4dc] text-[#b45309]" : "bg-[#ffe4e6] text-[#be123c]"
            }`}
          >
            {copy.badge}
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-black tracking-tight text-navy sm:text-[1.75rem]">
              {copy.title}
            </h1>
            <p className="mx-auto max-w-md text-[0.9375rem] leading-6 text-muted">
              {copy.text}
            </p>
          </div>
          <p className="flex items-center gap-2 rounded-2xl border border-line bg-white px-4 py-2.5 text-sm shadow-[0_4px_14px_rgba(9,38,91,0.06)]">
            <Glyph className="size-4 text-blue">
              <path d="M4 9.5 5.5 4h13L20 9.5" />
              <path d="M4 9.5h16v1a3 3 0 0 1-5.3 1.9 3 3 0 0 1-4.4 0A3 3 0 0 1 4 10.5Z" />
              <path d="M5.5 13v7h13v-7" />
            </Glyph>
            <span className="text-muted">Shop</span>
            <span className="font-bold text-navy">{shopName}</span>
          </p>
        </div>

        <ol className="flex flex-col border-t border-line px-6 py-6">
          {steps.map((step, index) => (
            <li key={step.title} className="relative flex gap-4 pb-6 last:pb-0">
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`absolute top-8 bottom-0 left-[15px] w-0.5 ${
                    step.state === "done" ? "bg-ok" : "bg-line"
                  }`}
                />
              ) : null}
              <StepDot state={step.state} />
              <div className="flex flex-col gap-0.5 pt-1">
                <p
                  className={`text-[0.9375rem] font-bold ${
                    step.state === "later" ? "text-muted" : "text-navy"
                  }`}
                >
                  {step.title}
                  {step.state === "now" ? (
                    <span className="ml-2 rounded-full bg-[#fff4dc] px-2 py-0.5 align-middle text-[11px] font-bold text-[#b45309]">
                      In progress
                    </span>
                  ) : null}
                </p>
                <p className="text-sm leading-6 text-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex items-start gap-3 border-t border-line bg-mist px-6 py-4">
          <Glyph className="mt-0.5 size-5 shrink-0 text-blue">
            <path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4Z" />
          </Glyph>
          <p className="text-sm leading-6 text-navy">
            Keep your phone close. We will reach you on the number you signed up with.
            This page opens your shop as soon as it is approved.
          </p>
        </div>
      </section>

      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        <Link
          href="/partner"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue px-5 text-sm font-bold text-white hover:bg-navy sm:w-auto"
        >
          <Glyph className="size-4">
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" />
          </Glyph>
          Check again
        </Link>
        <div className="w-full sm:w-auto">{signOut}</div>
      </div>
    </div>
  );
}

function StepDot({ state }: { state: "done" | "now" | "stopped" | "later" }) {
  if (state === "done") {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-ok text-white">
        <Glyph className="size-4">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </Glyph>
      </span>
    );
  }
  if (state === "now") {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fff4dc] ring-4 ring-[#fffbeb]">
        <span className="size-3 animate-pulse rounded-full bg-[#f59e0b]" />
      </span>
    );
  }
  if (state === "stopped") {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#ffe4e6] text-[#be123c]">
        <Glyph className="size-4">
          <path d="M7 7l10 10M17 7 7 17" />
        </Glyph>
      </span>
    );
  }
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-line bg-white">
      <span className="size-2 rounded-full bg-line" />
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
