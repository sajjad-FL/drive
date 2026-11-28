import { NextResponse, type NextRequest } from "next/server";
import { destination } from "../../../lib/access";
import { refreshSession } from "../../../lib/api";
import {
  applySession,
  dropSession,
  refreshCookie,
  requestOrigin,
} from "../../../lib/session";

export async function GET(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next") ?? "";
  const refresh = await refreshCookie();
  if (!refresh) return NextResponse.redirect(new URL("/login", request.url));
  const restored = await refreshSession(refresh, await requestOrigin());
  if (!restored.ok) {
    return dropSession(NextResponse.redirect(new URL("/login", request.url)));
  }
  return applySession(
    NextResponse.redirect(
      new URL(destination(restored.data.user.role, next), request.url),
    ),
    restored.data,
  );
}
