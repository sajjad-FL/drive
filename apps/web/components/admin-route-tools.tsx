"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function AdminRouteTools() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-2">
      <span className="hidden items-center gap-2 rounded-full border border-line bg-white px-3 py-2 text-xs font-bold text-ok sm:inline-flex">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#22c55e] opacity-40 motion-reduce:animate-none" />
          <span className="relative inline-flex size-2 rounded-full bg-[#16a34a]" />
        </span>
        Live data
      </span>
      <button
        type="button"
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-navy shadow-[0_4px_14px_rgba(9,38,91,0.05)] hover:border-sky-line hover:text-blue disabled:opacity-60"
        disabled={pending}
        aria-busy={pending}
        onClick={() => startTransition(() => router.refresh())}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6v5h-5" />
          <path d="M4 18v-5h5" />
          <path d="M6.1 9a7 7 0 0 1 11.6-2.6L20 9M4 15l2.3 2.6A7 7 0 0 0 17.9 15" />
        </svg>
        <span className="max-sm:sr-only">Refresh</span>
      </button>
    </div>
  );
}
