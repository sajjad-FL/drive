import { NextResponse, type NextRequest } from "next/server";
import { accessSecret, allows, homeFor, readAccessToken } from "./lib/access";
import { idFromSlug } from "./lib/listing";
import { API_URL } from "./lib/api-url";
import { refreshSession } from "./lib/api";
import { applySession, dropSession } from "./lib/session";

const AREAS = ["account", "partner", "admin"] as const;

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/vehicles/") || path.startsWith("/partners/")) {
    return listingGate(request);
  }
  const area = AREAS.find((name) => path === `/${name}` || path.startsWith(`/${name}/`));
  const session = readAccessToken(
    request.cookies.get("dk_access")?.value ?? "",
    accessSecret(),
  );
  const refresh = request.cookies.get("dk_refresh")?.value;

  if (path === "/login") {
    // Only page visits move a signed-in person on. Form posts from the page (a new
    // dealer's paper uploads run right after sign-up) must reach it, or they break.
    if (session && (request.method === "GET" || request.method === "HEAD"))
      return NextResponse.redirect(new URL(homeFor(session.role), request.url));
    return NextResponse.next();
  }

  if (!area) return NextResponse.next();
  if (!session && refresh && request.method !== "GET" && request.method !== "HEAD") {
    // A form post (server action) can't follow a redirect to /session/refresh without
    // losing its body, so renew the session here and let the post go through.
    return refreshInPlace(request, refresh, path);
  }
  if (!session && refresh) {
    const url = new URL("/session/refresh", request.url);
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (!session) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (!allows(session.role, area)) {
    return NextResponse.redirect(new URL(homeFor(session.role), request.url));
  }
  return NextResponse.next();
}

async function refreshInPlace(request: NextRequest, refresh: string, path: string) {
  const origin = `${request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "")}://${request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.host}`;
  const restored = await refreshSession(refresh, origin);
  if (!restored.ok) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path + request.nextUrl.search);
    return dropSession(NextResponse.redirect(url, 303));
  }
  const tokens = restored.data;
  const headers = new Headers(request.headers);
  const others = request.cookies
    .getAll()
    .filter((cookie) => cookie.name !== "dk_access" && cookie.name !== "dk_refresh")
    .map((cookie) => `${cookie.name}=${encodeURIComponent(cookie.value)}`);
  headers.set(
    "cookie",
    [
      ...others,
      `dk_access=${encodeURIComponent(tokens.accessToken)}`,
      `dk_refresh=${encodeURIComponent(tokens.refreshToken)}`,
    ].join("; "),
  );
  return applySession(NextResponse.next({ request: { headers } }), tokens);
}

async function listingGate(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const slug = path.split("/").filter(Boolean)[1] ?? "";
  const id = idFromSlug(slug);
  if (!id) return gone(request);
  const kind = path.startsWith("/vehicles/") ? "vehicles" : "partners";
  try {
    const response = await fetch(new URL(`/${kind}/${id}`, API_URL), {
      cache: "no-store",
    });
    if (response.status === 404 || response.status === 400) return gone(request);
  } catch {
    return NextResponse.next();
  }
  return NextResponse.next();
}

function gone(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/gone";
  return NextResponse.rewrite(url, { status: 404 });
}

export const config = {
  matcher: [
    "/login",
    "/account",
    "/account/:path*",
    "/partner",
    "/partner/:path*",
    "/admin",
    "/admin/:path*",
    "/vehicles/:path*",
    "/partners/:path*",
  ],
};
