"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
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

/** Phones: a menu button in the header that opens a panel from the right. */
export function PhoneMenu({
  links,
  person,
  help,
}: {
  links: NavLink[];
  /** Signed-in person, or none for a guest. */
  person: MenuPerson | null;
  help: NavLink[];
}) {
  const path = usePathname() ?? "/";
  const panel = useRef<HTMLDialogElement>(null);
  // The server snapshot stays empty through hydration. React then switches to
  // the client snapshot and mounts the interactive-only dialog.
  const mounted = useSyncExternalStore(subscribeMounted, clientMounted, serverMounted);

  // A new page closes the menu.
  useEffect(() => {
    panel.current?.close();
  }, [path]);

  const close = () => panel.current?.close();
  // The person's own pages, without repeating a main or help row.
  const extra = person?.items.filter(
    (item) => ![...links, ...help].some((link) => link.href === item.href),
  );

  return (
    <>
      <button
        type="button"
        aria-label={`Menu${person?.attention ? ", needs attention" : ""}`}
        aria-haspopup="dialog"
        onClick={() => panel.current?.showModal()}
        className="relative inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-navy active:bg-mist"
      >
        <Icon name="menu" className="size-5" />
        {person?.attention ? (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-white bg-[#f59e0b]"
          />
        ) : null}
      </button>
      {mounted ? (
        <dialog
          ref={panel}
          aria-label="Menu"
          // A press on the dimmed area outside the panel closes it.
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
          className="phone-menu fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(21rem,88vw)] max-w-none bg-white p-0 text-navy shadow-[-24px_0_60px_rgba(9,38,91,0.2)] backdrop:bg-navy/45"
        >
          <div className="flex min-h-full flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="flex h-12 items-center justify-between">
              <p className="text-lg font-extrabold">Menu</p>
              <button
                type="button"
                aria-label="Close menu"
                onClick={close}
                className="inline-flex size-11 items-center justify-center rounded-xl text-muted active:bg-mist"
              >
                <Icon name="close" className="size-5" />
              </button>
            </div>

            {person ? (
              <div className="mt-2 flex items-center gap-3 rounded-[18px] bg-mist p-3">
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
            ) : null}
            {person?.nudge ? (
              <Link
                href="/account/licence"
                className="mt-2 block rounded-[14px] border border-[#fde7b0] bg-[#fff8e8] px-3 py-2.5 text-[max(0.8125rem,12px)] leading-5 text-[#7a4a05]"
              >
                <span className="font-bold">{person.nudge.title}</span> ·{" "}
                {person.nudge.text}
              </Link>
            ) : null}

            <nav aria-label="Main" className="mt-3 flex flex-col">
              {links.map((link) => (
                <MenuLink key={link.href} link={link} path={path} />
              ))}
              {extra?.map((item) => (
                <MenuLink key={item.href} link={item} path={path} badge={item.badge} />
              ))}
            </nav>

            <div className="my-3 h-px bg-line" />
            <nav aria-label="Help" className="flex flex-col">
              {help.map((link) => (
                <MenuLink key={link.href} link={link} path={path} quiet />
              ))}
            </nav>

            <div className="mt-auto pt-4">
              {person ? (
                <form action={signOut}>
                  <button
                    type="submit"
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#fff1f2] text-[0.9375rem] font-bold text-[#be123c]"
                  >
                    <Icon name="logout" className="size-[1.15rem]" />
                    Sign out
                  </button>
                </form>
              ) : (
                <Link
                  href="/login"
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-[#1a7bff] to-[#0546c2] text-[0.9375rem] font-bold text-white"
                >
                  <Icon name="profile" className="size-5" />
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

function subscribeMounted() {
  return () => undefined;
}

function clientMounted() {
  return true;
}

function serverMounted() {
  return false;
}

function MenuLink({
  link,
  path,
  badge,
  quiet = false,
}: {
  link: NavLink;
  path: string;
  badge?: { text: string; tone: string };
  quiet?: boolean;
}) {
  // Home is only the home page here, since Find a vehicle has its own row.
  const current = link.href === "/" ? path === "/" : isCurrent(path, link.href);
  return (
    <Link
      href={link.href}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold active:bg-mist aria-[current=page]:bg-sky aria-[current=page]:text-blue ${
        quiet ? "text-[0.9375rem] text-muted" : "text-base text-navy"
      }`}
    >
      <Icon name={link.icon} className="size-5 shrink-0" />
      {link.label}
      {badge ? (
        <span
          className={`ml-auto rounded-full px-2 py-0.5 text-[11px] font-extrabold whitespace-nowrap ${badge.tone}`}
        >
          {badge.text}
        </span>
      ) : null}
    </Link>
  );
}

/** The pages the bottom tabs lead to. Like the app, the tabs show only on these. */
const TAB_HOMES = ["/", "/account", "/account/me"];

/**
 * Phones: Home, Bookings and Profile at the bottom, as in the customer flow. Inner pages
 * (results, a vehicle, a booking) keep their own back button and bottom bar instead.
 */
export function BottomTabs({ tabs }: { tabs: NavLink[] }) {
  const path = usePathname() ?? "/";
  const onTrip = path.startsWith("/account/bookings/");
  if (!TAB_HOMES.includes(path) && !onTrip) return null;
  return (
    <>
      {/* Room under the page as tall as the bar, so the last button is never hidden under it. */}
      <div
        aria-hidden="true"
        className="h-[calc(5.5rem+env(safe-area-inset-bottom))] shrink-0 md:hidden"
      />
      <nav
        aria-label="Tabs"
        className="tab-bar fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 md:hidden"
      >
        <div className="flex h-15 items-center gap-1.5 rounded-full border border-white/60 bg-white/60 p-1 shadow-[0_10px_30px_-10px_rgba(9,38,91,0.3)] backdrop-blur-xl backdrop-saturate-150">
          {tabs.map((tab) => {
            const current =
              tab.href === "/"
                ? path === "/"
                : path === tab.href || (tab.href === "/account" && onTrip);
            return (
              <Link
                key={tab.label}
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={`relative inline-flex h-[3.25rem] min-w-15 items-center justify-center gap-2 rounded-full px-5 text-[0.9375rem] font-bold transition-colors ${
                  current
                    ? "bg-[#e9edf3] text-navy"
                    : "text-muted hover:text-navy active:bg-mist"
                }`}
              >
                <Icon name={tab.icon} className="size-[1.45rem]" />
                <span className={current ? undefined : "sr-only"}>{tab.label}</span>
                {tab.dot ? (
                  <>
                    <span className="sr-only"> (needs attention)</span>
                    <span
                      aria-hidden="true"
                      className={`absolute top-2.5 size-2.5 rounded-full bg-[#ef4444] ring-2 ${
                        current ? "left-9 ring-[#e9edf3]" : "right-4 ring-white"
                      }`}
                    />
                  </>
                ) : null}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
