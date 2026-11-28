import { parseCookie, stringifySetCookie } from "cookie";

export const REFRESH_COOKIE_NAME = "dk_refresh";

const cookieBase = {
  httpOnly: true,
  secure: true,
  sameSite: "none" as const,
  path: "/auth",
};

export function refreshCookie(token: string, maxAgeSeconds: number): string {
  return stringifySetCookie({
    name: REFRESH_COOKIE_NAME,
    value: token,
    ...cookieBase,
    maxAge: maxAgeSeconds,
  });
}

export function clearRefreshCookie(): string {
  return stringifySetCookie({
    name: REFRESH_COOKIE_NAME,
    value: "",
    ...cookieBase,
    maxAge: 0,
  });
}

export function readRefreshCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;
  return parseCookie(header)[REFRESH_COOKIE_NAME];
}
