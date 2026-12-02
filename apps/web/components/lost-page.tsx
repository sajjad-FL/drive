import Link from "next/link";
import { PageMain } from "./page-main";

/** Friendly dead end: what happened and the two ways back. */
export function LostPage({ title, text }: { title: string; text: string }) {
  return (
    <PageMain plain narrow>
      <section className="flex flex-col items-center gap-5 rounded-[28px] border border-line bg-white px-6 py-14 text-center shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:py-20">
        <span className="relative flex size-24 items-center justify-center rounded-[28px] bg-sky text-blue">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-12"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 21 9 3M18 21 15 3M12 5v2M12 11v2M12 17v2" />
          </svg>
          <span className="absolute -top-2 -right-2 rounded-full bg-navy-deep px-2.5 py-1 text-xs font-extrabold text-white">
            404
          </span>
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">{title}</h1>
        <p className="max-w-md text-base leading-7 text-muted">{text}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/search"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue px-6 text-[0.9375rem] font-semibold text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)] hover:bg-ink"
          >
            Find a vehicle
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line bg-white px-6 text-[0.9375rem] font-semibold text-navy hover:border-sky-line"
          >
            Back to the home page
          </Link>
        </div>
      </section>
    </PageMain>
  );
}
