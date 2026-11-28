import Link from "next/link";
import type { ReactNode } from "react";

export function PageMain({
  children,
  plain = false,
}: {
  children: ReactNode;
  plain?: boolean;
}) {
  return (
    <main
      className={
        plain
          ? "mx-auto flex w-full max-w-5xl flex-col gap-5"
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
      className="inline-flex min-h-11 items-center text-sm font-medium text-blue"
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
      className={`inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold ${
        current ? "bg-navy text-white" : "border border-line bg-white text-navy"
      }`}
    >
      {children}
    </Link>
  );
}
