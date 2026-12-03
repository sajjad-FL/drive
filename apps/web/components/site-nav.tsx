"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { signOut } from "../app/login/actions";
import { isCurrent, type NavLink } from "../lib/nav";
import { Icon } from "./brand";

/** Desktop header links. The current one is blue, with a line under it. */
export function SiteNavLinks({ links }: { links: NavLink[] }) {
  const path = usePathname() ?? "/";
  return (
    <>
      {links.map((link) => {
        const current = isCurrent(path, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={`relative inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[0.9375rem] font-semibold after:absolute after:inset-x-3.5 after:-bottom-[0.8rem] after:h-[3px] after:rounded-full ${
              current
                ? "text-blue after:bg-blue"
                : "text-muted after:bg-transparent hover:bg-mist hover:text-navy"
            }`}
          >
            <Icon name={link.icon} className="size-[1.15rem]" />
            {link.label}
          </Link>
        );
      })}
    </>
  );
}

export type MenuPerson = {
  /** Two letters, or empty for the person icon. */
  initials: string;
  /** Shown on the button: a first name, or "Account". */
  short: string;
  name: string;
  phone: string;
  /** A dot on the button when something needs the person. */
  attention: boolean;
  /** A note at the top of the menu, such as the licence state. */
  nudge?: { title: string; text: string; progress: number };
  items: (NavLink & { badge?: { text: string; tone: string } })[];
};

/** Desktop: the person's name, opening their menu. */
export function AccountMenu({ person }: { person: MenuPerson }) {
  const path = usePathname() ?? "/";
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);

  // Close on a press outside the menu, or on Escape.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node)) {
        menu.current.open = false;
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menu.current) menu.current.open = false;
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <details ref={menu} className="group relative">
      <summary
        aria-label={`Account menu${person.attention ? ", needs attention" : ""}`}
        className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-[14px] border border-sky-line bg-white py-1 pr-3 pl-1 text-sm font-bold text-navy shadow-[0_0_0_4px_#eaf2ff] hover:bg-mist [&::-webkit-details-marker]:hidden"
      >
        <Avatar person={person} className="size-9 rounded-[10px] text-[0.8125rem]" dot />
        <span className="max-w-[8rem] truncate">{person.short}</span>
        <Icon
          name="down"
          className="size-4 text-muted transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="absolute top-[calc(100%+0.6rem)] right-0 z-40 w-[19rem] rounded-[20px] border border-line bg-white p-2 shadow-[0_24px_60px_rgba(9,38,91,0.2)]">
        <div className="flex items-center gap-3 p-3">
          <Avatar person={person} className="size-11 rounded-[13px] text-sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-extrabold">{person.name}</span>
            {person.phone ? (
              <span className="text-[max(0.8125rem,12px)] text-muted">
                {person.phone}
              </span>
            ) : null}
          </span>
        </div>
        {person.nudge ? (
          <div className="mx-1.5 mb-2 rounded-[14px] border border-[#fde7b0] bg-[#fff8e8] px-3 py-2.5 text-[max(0.8125rem,12px)] leading-5 text-[#7a4a05]">
            <span className="font-bold">{person.nudge.title}</span> · {person.nudge.text}
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#fde7b0]">
              <span
                className="block h-full rounded-full bg-[#f59e0b]"
                style={{ width: `${person.nudge.progress}%` }}
              />
            </span>
          </div>
        ) : null}
        <nav aria-label="Account" className="flex flex-col">
          {person.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent(path, item.href) ? "page" : undefined}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#33405a] hover:bg-mist aria-[current=page]:bg-mist aria-[current=page]:text-blue"
            >
              <Icon name={item.icon} className="size-[1.15rem]" />
              {item.label}
              {item.badge ? (
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${item.badge.tone}`}
                >
                  {item.badge.text}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
        <div className="mx-2 my-1.5 h-px bg-line" />
        <form action={signOut}>
          <button
            type="submit"
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#be123c] hover:bg-[#fff1f2]"
          >
            <Icon name="logout" className="size-[1.15rem]" />
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}

function Avatar({
  person,
  className,
  dot = false,
}: {
  person: MenuPerson;
  className: string;
  dot?: boolean;
}) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center bg-linear-to-b from-[#2d8cff] to-[#0546c2] font-extrabold text-white ${className}`}
    >
      {person.initials || <Icon name="profile" className="size-[55%]" />}
      {dot && person.attention ? (
        <span className="absolute -right-1 -bottom-1 size-3.5 rounded-full border-2 border-white bg-[#f59e0b]" />
      ) : null}
    </span>
  );
}

/** Phones: the floating bottom tabs. The open one is a blue pill with its name. */
export function TabLinks({ tabs }: { tabs: NavLink[] }) {
  return <TabRow tabs={tabs} path={usePathname() ?? "/"} />;
}

/** The tabs with none marked, while the address streams in. */
export function TabLinksFallback({ tabs }: { tabs: NavLink[] }) {
  return <TabRow tabs={tabs} path={null} />;
}

function TabRow({ tabs, path }: { tabs: NavLink[]; path: string | null }) {
  return (
    <div className="flex h-16 items-center gap-1 px-1.5">
      {tabs.map((tab) => {
        const current = path != null && isCurrent(path, tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={`relative inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-[17px] text-[0.8125rem] font-extrabold transition-[flex-grow,background-color] duration-200 ${
              current
                ? "flex-[1.5] bg-linear-to-br from-[#2d8cff] to-[#0546c2] text-white shadow-[0_8px_18px_-8px_rgba(7,85,232,0.8)]"
                : "flex-1 text-muted active:bg-mist"
            }`}
          >
            <Icon name={tab.icon} className="size-5 shrink-0" />
            <span className={current ? "truncate" : "sr-only"}>{tab.label}</span>
            {tab.dot ? (
              <>
                <span className="sr-only"> (needs attention)</span>
                <span
                  aria-hidden="true"
                  className={`absolute top-2.5 size-2 rounded-full bg-[#f59e0b] ${
                    current ? "right-3" : "left-[calc(50%+0.4rem)]"
                  }`}
                />
              </>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
