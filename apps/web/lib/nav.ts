import type { Role } from "@drivekhom/shared";
import type { IconName } from "../components/brand";

/** Who is looking: a role, or nobody signed in. */
export type Viewer = Role | "guest";

export type NavLink = { href: string; label: string; icon: IconName; dot?: boolean };

/** Header links. Each person sees only the part of the site that is theirs. */
export function navLinks(viewer: Viewer): NavLink[] {
  switch (viewer) {
    case "customer":
      return [
        { href: "/search", label: "Find a vehicle", icon: "search" },
        { href: "/account", label: "My trips", icon: "trips" },
      ];
    case "partner":
      return [{ href: "/partner", label: "My shop", icon: "store" }];
    case "admin":
      return [{ href: "/admin", label: "Admin", icon: "shield" }];
    default:
      return [
        { href: "/search", label: "Find a vehicle", icon: "search" },
        { href: "/partner", label: "For dealers", icon: "store" },
      ];
  }
}

/** Where "Account" leads. */
export function homeOf(viewer: Viewer): string {
  if (viewer === "guest") return "/login";
  if (viewer === "partner") return "/partner";
  if (viewer === "admin") return "/admin";
  return "/account";
}

/** The customer's own pages that sit under the Account tab rather than My trips. */
const ACCOUNT_PAGES = ["/account/me", "/account/licence", "/account/settings"];

/** The current page belongs to this link: the link itself, or a page under it. */
export function isCurrent(path: string, href: string): boolean {
  if (href === "/") return path === "/" || path.startsWith("/search");
  if (href === "/account/me") return ACCOUNT_PAGES.some((page) => under(path, page));
  if (href === "/account") {
    return under(path, href) && !ACCOUNT_PAGES.some((page) => under(path, page));
  }
  return under(path, href);
}

function under(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}
