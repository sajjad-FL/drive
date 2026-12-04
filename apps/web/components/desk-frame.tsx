import Link from "next/link";
import type { ReactNode } from "react";

export type DeskIconName =
  | "inbox"
  | "calendar"
  | "vehicle"
  | "pin"
  | "file"
  | "key"
  | "return"
  | "wallet"
  | "star"
  | "settings"
  | "rupee"
  | "logout"
  | "plus"
  | "store";

export type DeskLink = {
  href: string;
  label: string;
  current?: boolean;
  icon?: DeskIconName;
  group?: string;
  badge?: string;
};
export type DeskTab = {
  href: string;
  label: string;
  current?: boolean;
  badge?: string;
  /** Shown above the label on phones. */
  icon?: DeskIconName;
};
export type DeskStat = {
  label: string;
  value: string;
  icon?: DeskIconName;
  tone?: "blue" | "teal" | "green" | "amber";
  hint?: string;
};
export type DeskBar = { label: string; value: number; text?: string };

const TONES = {
  blue: "bg-sky text-blue",
  teal: "bg-[#e3f8f4] text-[#0f9a8a]",
  green: "bg-[#e6f8ec] text-[#16a34a]",
  amber: "bg-[#fff4dc] text-[#d97706]",
} as const;

export function DeskFrame({
  kicker,
  title,
  subtitle,
  action,
  items,
  footer,
  children,
  mobileMenu = true,
  hideHeader = false,
  back,
  tabs,
  phoneTabs = true,
  phoneTitle,
  wide = false,
  phoneFooter = true,
  stickyMobileMenu = false,
}: {
  kicker?: string;
  title: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  items: DeskLink[];
  footer?: ReactNode;
  children: ReactNode;
  /** Show the scrolling chip menu on phones. Off when the page has its own tab bar. */
  mobileMenu?: boolean;
  /** Skip the title row, for pages that open with their own banner. */
  hideHeader?: boolean;
  /** Phones: a back link above the title, for pages reached from a hub. */
  back?: { href: string; label: string };
  /** Pages that share one menu item, as a row of tabs under the title. */
  tabs?: DeskTab[];
  /** Show the tabs on phones too. Off when phones reach those pages from a hub. */
  phoneTabs?: boolean;
  /** Phones: a title of its own when the tabs are not shown. */
  phoneTitle?: string;
  /** The dealer desk: a short menu beside wide content. */
  wide?: boolean;
  /** Show the footer under the page on phones. */
  phoneFooter?: boolean;
  /** Keep the scrolling menu available below the site header on smaller screens. */
  stickyMobileMenu?: boolean;
}) {
  const groups: { name: string | undefined; items: DeskLink[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.name === item.group) last.items.push(item);
    else groups.push({ name: item.group, items: [item] });
  }
  return (
    <div className="desk flex flex-col gap-6 md:flex-row md:items-start lg:gap-8">
      <aside
        className={`md:sticky md:top-24 md:shrink-0 ${wide ? "md:w-52" : "md:w-60"} ${
          mobileMenu ? "" : "max-md:hidden"
        } ${
          stickyMobileMenu
            ? "max-md:sticky max-md:top-[4.25rem] max-md:z-30 max-md:-mx-4 max-md:border-b max-md:border-line max-md:bg-mist/95 max-md:px-4 max-md:py-2 max-md:backdrop-blur sm:max-md:-mx-6 sm:max-md:px-6"
            : ""
        }`}
      >
        <div className="md:rounded-[22px] md:border md:border-line md:bg-white md:p-3 md:shadow-[0_8px_28px_rgba(9,38,91,0.06)]">
          {kicker ? (
            <p className="hidden px-3 pt-1 text-[11px] font-bold tracking-[0.14em] text-muted uppercase md:block">
              {kicker}
            </p>
          ) : null}
          <nav
            aria-label={title}
            className={`flex gap-2 overflow-x-auto pb-1 ${kicker ? "md:mt-2" : ""} [scrollbar-width:none] md:flex-col md:gap-0 md:overflow-visible md:pb-0 [&::-webkit-scrollbar]:hidden`}
          >
            {groups.map((group, at) => (
              <div
                key={group.name ?? `group-${at}`}
                className={`flex shrink-0 gap-2 md:flex-col md:gap-0.5 md:[&:not(:first-child)]:mt-3 ${
                  group.items.some((item) => item.current) ? "max-md:order-first" : ""
                }`}
              >
                {group.name ? (
                  <p className="hidden px-3 pt-1 pb-1 text-xs font-semibold text-muted md:block">
                    {group.name}
                  </p>
                ) : null}
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={item.current ? "page" : undefined}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-semibold max-md:border ${
                      item.current ? "max-md:order-first" : ""
                    } ${
                      item.current && wide
                        ? "bg-sky text-blue"
                        : item.current
                          ? "border-blue bg-blue text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.7)]"
                          : "text-navy hover:bg-mist max-md:border-line max-md:bg-white"
                    }`}
                  >
                    {item.icon ? (
                      <DeskIcon
                        name={item.icon}
                        className={`size-5 shrink-0 ${item.current && !wide ? "text-white" : "text-blue"}`}
                      />
                    ) : null}
                    <span className="whitespace-nowrap md:flex-1">{item.label}</span>
                    {item.badge ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          wide
                            ? "bg-[#ef4444] text-white"
                            : item.current
                              ? "bg-white/20 text-white"
                              : "bg-sky text-blue"
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          {footer ? (
            <div className="mt-3 hidden border-t border-line pt-3 md:block">{footer}</div>
          ) : null}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
        {back ? (
          <Link
            href={back.href}
            className="-mb-3 inline-flex min-h-10 w-fit items-center gap-1.5 text-sm font-semibold text-blue md:hidden"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5M11 6l-6 6 6 6" />
            </svg>
            {back.label}
          </Link>
        ) : null}
        <div
          className={`flex flex-wrap items-end justify-between gap-4 ${hideHeader ? "hidden" : ""}`}
        >
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-[1.625rem] font-extrabold tracking-tight text-navy sm:text-[2.125rem]">
              {phoneTitle ? (
                <>
                  <span className="md:hidden">{phoneTitle}</span>
                  <span className="max-md:hidden">{title}</span>
                </>
              ) : (
                title
              )}
            </h1>
            {subtitle}
          </div>
          {action}
        </div>
        {tabs ? <DeskTabs label={title} tabs={tabs} phone={phoneTabs} /> : null}
        {children}
        {footer && phoneFooter ? <div className="md:hidden">{footer}</div> : null}
      </div>
    </div>
  );
}

function DeskTabs({
  label,
  tabs,
  phone,
}: {
  label: string;
  tabs: DeskTab[];
  phone: boolean;
}) {
  return (
    <nav
      aria-label={`${label} pages`}
      className={`w-full gap-1 rounded-[18px] border border-line bg-white p-1.5 shadow-[0_4px_16px_rgba(9,38,91,0.05)] [scrollbar-width:none] md:w-fit md:max-w-full md:gap-0.5 md:overflow-x-auto md:rounded-[14px] md:p-1 md:shadow-none [&::-webkit-scrollbar]:hidden ${
        phone ? "flex" : "hidden md:flex"
      }`}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={`relative inline-flex items-center justify-center font-semibold whitespace-nowrap max-md:min-h-16 max-md:min-w-0 max-md:flex-1 max-md:flex-col max-md:gap-1.5 max-md:rounded-[13px] max-md:text-xs max-[374px]:text-[10px]! md:min-h-10 md:shrink-0 md:gap-1 md:rounded-[10px] md:px-4 md:text-sm ${
            tab.current
              ? "bg-blue text-white"
              : "text-muted hover:bg-mist hover:text-navy"
          }`}
        >
          {tab.icon ? (
            <DeskIcon
              name={tab.icon}
              className={`size-5 md:hidden ${tab.current ? "text-white" : "text-blue"}`}
            />
          ) : null}
          {tab.label}
          {tab.badge ? (
            <span
              className={`rounded-full px-1.5 text-xs leading-5 font-bold max-md:absolute max-md:top-1.5 max-md:left-[calc(50%+0.5rem)] max-md:min-w-4 max-md:bg-[#ef4444] max-md:px-1 max-md:text-center max-md:text-[10px] max-md:leading-4 max-md:text-white ${
                tab.current ? "md:bg-white/20 md:text-white" : "md:bg-sky md:text-blue"
              }`}
            >
              {tab.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function StatGrid({ stats }: { stats: DeskStat[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map((stat) => (
        <li
          key={stat.label}
          className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-4 shadow-[0_8px_28px_rgba(9,38,91,0.06)] sm:p-5"
        >
          {stat.icon ? (
            <span
              className={`flex size-10 items-center justify-center rounded-xl ${TONES[stat.tone ?? "blue"]}`}
            >
              <DeskIcon name={stat.icon} className="size-5" />
            </span>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold text-muted">{stat.label}</p>
            <p className="text-[1.75rem] leading-none font-extrabold tracking-tight text-navy">
              {stat.value}
            </p>
            {stat.hint ? <p className="mt-1.5 text-xs text-muted">{stat.hint}</p> : null}
          </div>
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

export function DeskIcon({
  name,
  className = "size-5",
}: {
  name: DeskIconName;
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

const PATHS: Record<DeskIconName, ReactNode> = {
  inbox: (
    <>
      <path d="M4 13h4l1.5 3h5L16 13h4" />
      <path d="M5.5 5h13L21 13v6H3v-6Z" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  vehicle: (
    <>
      <circle cx="6" cy="17.5" r="2.5" />
      <circle cx="18" cy="17.5" r="2.5" />
      <path d="M8.5 17.5h6.5l-2-8h3l2.5 8M12 9.5h4" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.2" />
    </>
  ),
  file: (
    <>
      <path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8Z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m10.9 12.1 8.6-8.6M16 7l2.5 2.5M14 9l2 2" />
    </>
  ),
  return: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>
  ),
  wallet: (
    <>
      <path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4h-12A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
      <path d="M3 6.5A2.5 2.5 0 0 0 5.5 9h14v6H16a3 3 0 0 1 0-6" />
    </>
  ),
  star: <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.3l-5.5 3 1-6.2L3 9.7l6.2-.9z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  rupee: <path d="M6 4h12M6 9h12M9 4c5.5 0 5.5 10 0 10H6l8.5 7" />,
  logout: (
    <>
      <path d="M9 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H9" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  store: (
    <>
      <path d="M3 9 5 4h14l2 5" />
      <path d="M4 9v11h16V9" />
      <path d="M3 9h18M9 20v-6h6v6" />
    </>
  ),
};

/** Sign out as a quiet row at the foot of the desk menu. */
export function SignOutButton({ action }: { action: () => Promise<void> }) {
  return (
    <form action={action}>
      <button
        type="submit"
        className="inline-flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-mist max-md:border max-md:border-line max-md:bg-white max-md:justify-center"
      >
        <DeskIcon name="logout" className="size-5 text-muted" />
        Sign out
      </button>
    </form>
  );
}
