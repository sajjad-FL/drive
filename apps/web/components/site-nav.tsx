"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Home", match: (path: string) => path === "/" },
  { href: "/search", label: "Find a Vehicle", match: (path: string) => path.startsWith("/search") },
  { href: "/account", label: "Bookings", match: (path: string) => path.startsWith("/account") },
  { href: "/partner", label: "For Dealers", match: (path: string) => path.startsWith("/partner") },
] as const;

/** Desktop header links. The current section sits in a light blue pill. */
export function SiteNav() {
  const path = usePathname() ?? "/";
  return (
    <>
      {LINKS.map((link) => {
        const current = link.match(path);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-xl px-5 text-[15px] font-semibold ${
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
