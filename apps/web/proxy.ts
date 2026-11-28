import { NextResponse, type NextRequest } from "next/server";
import { accessSecret, allows, homeFor, readAccessToken } from "./lib/access";
import { idFromSlug } from "./lib/listing";

const API_URL = process.env.API_URL ?? "http://localhost:4000";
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
    if (session)
      return NextResponse.redirect(new URL(homeFor(session.role), request.url));
    return NextResponse.next();
  }

  if (!area) return NextResponse.next();
  if (!session && refresh) {
    const url = new URL("/session/refresh", request.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (!session) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (!allows(session.role, area)) {
    return NextResponse.redirect(new URL(homeFor(session.role), request.url));
  }
  return NextResponse.next();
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
