"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RetryButton({ label = "Try again" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-5 text-[0.9375rem] font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.55)] transition hover:brightness-110 disabled:opacity-70"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={`size-4 ${pending ? "animate-spin" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </svg>
      <span>{pending ? "Retrying…" : label}</span>
    </button>
  );
}
