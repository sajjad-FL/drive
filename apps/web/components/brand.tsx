import type { ReactNode } from "react";

/** DriveKhom logo: navy tile with a road wedge, and the two-tone wordmark. */
export function Brand({ tagline = true }: { tagline?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-xl bg-navy text-white"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <path d="M4 18 L20 6 L20 18 Z" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="wordmark text-xl text-navy">
          Drive<span className="text-blue">Khom</span>
        </span>
        {tagline ? (
          <span className="mt-0.5 text-[11px] font-semibold text-muted">
            Book. Drive. Easy.
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** Small line icons for the tab bar and feature lists. */
export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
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
      {PATHS[name]}
    </svg>
  );
}

export type IconName =
  | "home"
  | "bookings"
  | "profile"
  | "pin"
  | "search"
  | "store"
  | "scooter"
  | "calendar"
  | "star"
  | "shield"
  | "chevron"
  | "check";

const PATHS: Record<IconName, ReactNode> = {
  home: (
    <>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 10v10h14V10" />
    </>
  ),
  bookings: (
    <>
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M4 10h16" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z" />
      <circle cx="12" cy="9" r="2.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  store: (
    <>
      <path d="M3 9 5 4h14l2 5" />
      <path d="M4 9v11h16V9" />
      <path d="M3 9h18M9 20v-6h6v6" />
    </>
  ),
  scooter: (
    <>
      <circle cx="6" cy="17" r="3" />
      <circle cx="18" cy="17" r="3" />
      <path d="M6 17h7l3-8h3M14 5h3l-1 4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  star: <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9Z" />,
  shield: (
    <>
      <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  check: <path d="m5 12 5 5 9-10" />,
};
