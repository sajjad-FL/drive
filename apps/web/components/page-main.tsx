import Link from "next/link";
import type { ReactNode } from "react";

export function PageMain({
  children,
  plain = false,
  narrow = false,
  wide = false,
}: {
  children: ReactNode;
  plain?: boolean;
  narrow?: boolean;
  /** As wide as the site header. */
  wide?: boolean;
}) {
  return (
    <main
      data-wide={wide || undefined}
      className={
        plain
          ? `mx-auto flex w-full ${narrow ? "max-w-3xl" : wide ? "max-w-7xl" : "max-w-5xl"} flex-col gap-5`
          : "stage-3d mx-auto flex w-full max-w-3xl flex-col gap-5 px-5 py-6 sm:px-8 sm:py-8"
      }
    >
      {children}
    </main>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-blue hover:text-ink"
    >
      {children}
    </Link>
  );
}

export function TypeChip({
  href,
  current,
  children,
}: {
  href: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold ${
        current
          ? "border-blue bg-blue text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)]"
          : "border-line bg-white text-navy hover:border-sky-line"
      }`}
    >
      {children}
    </Link>
  );
}

/** Underlined tab, as on the dealer page. */
export function TabLink({
  href,
  current,
  children,
}: {
  href: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-12 flex-1 items-center justify-center gap-1 border-b-[3px] text-sm ${
        current
          ? "border-blue font-extrabold text-blue"
          : "border-transparent font-semibold text-muted hover:text-navy"
      }`}
    >
      {children}
    </Link>
  );
}
