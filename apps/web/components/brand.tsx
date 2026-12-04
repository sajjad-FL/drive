import type { ReactNode } from "react";

/** Dwijo logo: blue tile with a car, and the two-tone wordmark. */
export function Brand({ tagline = true }: { tagline?: boolean | "desktop" }) {
  return (
    <span className="inline-flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-[13px] bg-linear-to-b md:size-11 from-[#2d8cff] to-[#0646c8] text-white shadow-[0_6px_16px_rgba(7,85,232,0.3)]"
      >
        <svg viewBox="0 0 24 24" className="size-7" fill="currentColor">
          <path d="M6.2 6.5A2 2 0 0 1 8 5.3h8a2 2 0 0 1 1.8 1.2L19.3 10H20a1 1 0 0 1 0 2h-.2l.2.8V17a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-1h-9v1a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4.2l.2-.8H4a1 1 0 0 1 0-2h.7Zm1.4.8L6.6 10h10.8l-1-2.7a.6.6 0 0 0-.6-.4H8.2a.6.6 0 0 0-.6.4ZM7 12.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm10 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM9.5 13a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1Z" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="wordmark text-[1.375rem] text-navy md:text-[1.625rem]">
          Dwi<span className="text-blue">jo</span>
        </span>
        {tagline ? (
          <span
            className={`mt-1 text-xs font-medium text-navy italic md:text-[max(0.8125rem,12px)] ${
              tagline === "desktop" ? "hidden md:inline" : ""
            }`}
          >
            Book. Drive. Easy.
          </span>
        ) : null}
      </span>
    </span>
  );
}

/** Small line icons for the tab bar and feature lists. */
export function Icon({
  name,
  className = "size-5",
}: {
  name: IconName;
  className?: string;
}) {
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
  | "check"
  | "trips"
  | "licence"
  | "settings"
  | "help"
  | "chat"
  | "logout"
  | "back"
  | "down"
  | "menu"
  | "close"
  | "route"
  | "receipt"
  | "alert"
  | "clock"
  | "plus"
  | "phone"
  | "calendarAdd";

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
  star: (
    <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.2L12 17.4l-5.6 2.9 1.1-6.2L3 9.7l6.2-.9Z" />
  ),
  shield: (
    <>
      <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  check: <path d="m5 12 5 5 9-10" />,
  trips: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="2.5" />
      <path d="M9 7V5h6v2M4 12h16" />
    </>
  ),
  licence: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6 16a3 3 0 0 1 6 0M14 10h4M14 13.5h4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01" />
    </>
  ),
  chat: <path d="M4 5h16v11H9l-5 4Z" />,
  logout: (
    <path d="M9 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H9M16 17l5-5-5-5M21 12H9" />
  ),
  back: <path d="m15 6-6 6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  route: <path d="M3 11 21 3l-8 18-2-8Z" />,
  receipt: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6M9 12h6" />,
  alert: <path d="M12 3 2 20h20ZM12 10v4M12 17h.01" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />,
  calendarAdd: (
    <>
      <rect x="4" y="4" width="16" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M4 10h16M12 13v5M9.5 15.5h5" />
    </>
  ),
};
