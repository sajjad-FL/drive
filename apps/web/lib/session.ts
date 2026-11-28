import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import type { SessionTokens } from "./api.js";

const ACCESS = "dk_access";
const REFRESH = "dk_refresh";

export async function writeSession(tokens: SessionTokens): Promise<void> {
  const jar = await cookies();
  const base = cookieBase();
  jar.set(ACCESS, tokens.accessToken, { ...base, maxAge: tokens.accessExpiresIn });
  jar.set(REFRESH, tokens.refreshToken, { ...base, maxAge: tokens.refreshMaxAge });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  const base = cookieBase();
  jar.set(ACCESS, "", { ...base, maxAge: 0 });
  jar.set(REFRESH, "", { ...base, maxAge: 0 });
}

export async function refreshCookie(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH)?.value;
}

export function applySession(
  response: NextResponse,
  tokens: SessionTokens,
): NextResponse {
  const base = cookieBase();
  response.cookies.set(ACCESS, tokens.accessToken, {
    ...base,
    maxAge: tokens.accessExpiresIn,
  });
  response.cookies.set(REFRESH, tokens.refreshToken, {
    ...base,
    maxAge: tokens.refreshMaxAge,
  });
  return response;
}

export function dropSession(response: NextResponse): NextResponse {
  const base = cookieBase();
  response.cookies.set(ACCESS, "", { ...base, maxAge: 0 });
  response.cookies.set(REFRESH, "", { ...base, maxAge: 0 });
  return response;
}

export async function requestOrigin(): Promise<string> {
  const header = await headers();
  const host = header.get("x-forwarded-host") ?? header.get("host") ?? "localhost:3000";
  const proto = header.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}
