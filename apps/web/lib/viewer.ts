import { cookies } from "next/headers";
import { connection } from "next/server";
import { accessSecret, readAccessToken } from "./access";
import type { Viewer } from "./nav";

/** The role in the session cookie. A lapsed access token with a refresh token still counts as signed in. */
export async function viewer(): Promise<Viewer> {
  const session = await accessSession();
  if (session) return session;
  const jar = await cookies();
  // The token is refreshed on the next protected page. Until then, assume a customer.
  return jar.get("dk_refresh")?.value ? "customer" : "guest";
}

/** A valid access token. A refresh cookie alone is not signed in. */
export async function accessSession(): Promise<Exclude<Viewer, "guest"> | null> {
  const jar = await cookies();
  // The token's expiry is checked against the clock, so this renders per request.
  await connection();
  const session = readAccessToken(jar.get("dk_access")?.value ?? "", accessSecret());
  return session?.role ?? null;
}
