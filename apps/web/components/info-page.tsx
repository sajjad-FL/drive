import Link from "next/link";
import type { ReactNode } from "react";

export type InfoIconName =
  | "steps"
  | "question"
  | "phone"
  | "shield"
  | "file"
  | "refund"
  | "search"
  | "compass";

/** Navy banner that opens every info page. */
export function InfoHero({
  eyebrow,
  title,
  lead,
  icon,
}: {
  eyebrow: string;
  title: string;
  lead?: ReactNode;
  icon: InfoIconName;
}) {
  return (
    <header className="relative overflow-hidden rounded-[26px] bg-navy-deep px-6 py-8 text-white sm:px-10 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_-10%,rgba(45,140,255,0.55),transparent_45%),radial-gradient(circle_at_10%_120%,rgba(45,140,255,0.25),transparent_40%)]"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-[#7fc4ff] ring-1 ring-white/15 sm:size-16">
          <InfoIcon name={icon} className="size-7 sm:size-8" />
        </span>
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold tracking-[0.16em] text-[#9db9f5] uppercase">
            {eyebrow}
          </p>
          <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
            {title}
          </h1>
          {lead ? (
            <p className="max-w-2xl text-base leading-7 text-white/85 sm:text-[1.0625rem]">{lead}</p>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/** White content card with readable text spacing. */
export function InfoCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`info-prose rounded-[22px] border border-line bg-white p-6 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-8 ${className}`}
    >
      {children}
    </section>
  );
}

const RELATED: Record<string, { label: string; text: string; icon: InfoIconName }> = {
  "/": { label: "Towns with vehicles", text: "See where you can book", icon: "compass" },
  "/search": { label: "Find a vehicle", text: "Pick dates and browse", icon: "search" },
  "/how-it-works": { label: "How booking works", text: "From code to return", icon: "steps" },
  "/faq": { label: "Questions", text: "Quick answers", icon: "question" },
  "/contact": { label: "Contact", text: "Help and emergency numbers", icon: "phone" },
  "/privacy": { label: "Privacy", text: "What we keep and why", icon: "shield" },
  "/terms": { label: "Terms", text: "The rules of a booking", icon: "file" },
  "/refunds": { label: "Refunds and cancellation", text: "When the fee comes back", icon: "refund" },
};

/** "Keep reading" cards at the foot of an info page. */
export function RelatedPages({ hrefs }: { hrefs: (keyof typeof RELATED)[] }) {
  return (
    <nav aria-label="Related pages" className="flex flex-col gap-3">
      <p className="text-sm font-bold text-muted">Keep reading</p>
      <ul className="grid gap-3 sm:grid-cols-3">
        {hrefs.map((href) => {
          const page = RELATED[href]!;
          return (
            <li key={href}>
              <Link
                href={href}
                className="group flex h-full items-center gap-3 rounded-2xl border border-line bg-white p-4 hover:border-sky-line hover:shadow-[0_8px_24px_rgba(9,38,91,0.08)]"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky text-blue">
                  <InfoIcon name={page.icon} className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-bold text-navy">{page.label}</span>
                  <span className="text-xs text-muted">{page.text}</span>
                </span>
                <span className="text-muted transition-transform group-hover:translate-x-0.5">
                  <InfoIcon name="arrow" className="size-4" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function InfoIcon({
  name,
  className = "size-5",
}: {
  name: InfoIconName | "arrow" | "check" | "alert" | "plus";
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

const PATHS: Record<InfoIconName | "arrow" | "check" | "alert" | "plus", ReactNode> = {
  steps: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  question: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01" />
    </>
  ),
  phone: (
    <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
  ),
  shield: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.7 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.8 7.5-9.5V6Z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.4" />
    </>
  ),
  file: (
    <>
      <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  refund: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M9 9h6M9 12h6M11 9c3 0 3 6 0 6H9l4 3" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 5 5" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5Z" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  check: <path d="m5 12 5 5L20 7" />,
  alert: (
    <>
      <path d="M12 3 2 20h20Z" />
      <path d="M12 10v4M12 17h.01" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
};
