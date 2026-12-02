"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const LINKS = [
  {
    href: "/",
    label: "Home",
    match: (path: string) => path === "/" || path.startsWith("/search"),
  },
  { href: "/account", label: "Bookings", match: (path: string) => path.startsWith("/account") },
  { href: "/partner", label: "For Dealers", match: (path: string) => path.startsWith("/partner") },
] as const;

/** Desktop header links. The current section sits in a light blue pill. */
export function SiteNav() {
  return <SiteNavLinks path={usePathname() ?? "/"} />;
}

/** The links without the current page marked, while the path streams in. */
export function SiteNavFallback() {
  return <SiteNavLinks path={null} />;
}

function SiteNavLinks({ path }: { path: string | null }) {
  return (
    <>
      {LINKS.map((link) => {
        const current = path != null && link.match(path);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-xl px-5 text-[0.9375rem] font-semibold ${
              current ? "bg-sky text-blue" : "text-navy hover:bg-mist"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </>
  );
}

/** Phone header: the menu button and its list of the same links. */
export function MobileMenu() {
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
    <details ref={menu} className="group relative md:hidden">
      <summary
        aria-label="Menu"
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-xl text-navy hover:bg-mist [&::-webkit-details-marker]:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-7"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </summary>
      <nav
        aria-label="Menu"
        className="absolute top-13 left-0 z-30 flex w-60 flex-col gap-1 rounded-2xl border border-line bg-white p-2 shadow-[0_16px_40px_rgba(9,38,91,0.16)]"
      >
        {[...LINKS, { href: "/login", label: "Sign in", match: (p: string) => p === "/login" }].map(
          (link) => {
            const current = link.match(path);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={`inline-flex min-h-12 items-center rounded-xl px-4 text-base font-semibold ${
                  current ? "bg-sky text-blue" : "text-navy hover:bg-mist"
                }`}
              >
                {link.label}
              </Link>
            );
          },
        )}
      </nav>
    </details>
  );
}

/** The menu button's place while the menu streams in. */
export function MobileMenuFallback() {
  return <span aria-hidden="true" className="size-11 md:hidden" />;
}

/** Bell in the header. There are no notifications yet, so it opens your bookings. */
export function BellLink() {
  return (
    <Link
      href="/account"
      aria-label="Your bookings"
      className="inline-flex size-11 items-center justify-center rounded-xl text-blue hover:bg-mist"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-7 md:size-6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    </Link>
  );
}
