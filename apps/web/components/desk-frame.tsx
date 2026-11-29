import Link from "next/link";
import type { ReactNode } from "react";

export type DeskLink = { href: string; label: string; current?: boolean };
export type DeskStat = { label: string; value: string };
export type DeskBar = { label: string; value: number; text?: string };

export function DeskFrame({
  kicker,
  title,
  items,
  children,
}: {
  kicker: string;
  title: string;
  items: DeskLink[];
  children: ReactNode;
}) {
  return (
    <div className="desk flex flex-col gap-6 md:flex-row md:items-start">
      <aside className="md:sticky md:top-20 md:w-48 md:shrink-0">
        <p className="px-2 text-xs font-semibold tracking-[0.14em] text-muted uppercase">
          {kicker}
        </p>
        <nav
          aria-label={title}
          className="mt-2 flex gap-1 overflow-x-auto pb-1 md:flex-col md:overflow-visible"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center rounded-lg px-3 text-sm font-medium ${
                item.current
                  ? "bg-white text-navy shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                  : "text-navy hover:bg-white"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <h1 className="text-3xl font-semibold tracking-tight text-navy">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function StatGrid({ stats }: { stats: DeskStat[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((stat) => (
        <li
          key={stat.label}
          className="rounded-[18px] border border-line bg-white px-4 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <p className="text-sm font-medium text-muted">{stat.label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-navy">
            {stat.value}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function Meter({ rows }: { rows: DeskBar[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-navy">{row.label}</span>
            <span className="text-muted">{row.text ?? String(row.value)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-mist">
            <div
              className="h-1.5 rounded-full bg-blue"
              style={{ width: `${Math.round((row.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
