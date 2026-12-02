import { cookies } from "next/headers";
import { API_URL } from "./api-url";

export async function authed(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<{ ok: true; body: unknown } | { ok: false; error: string }> {
  const token = (await cookies()).get("dk_access")?.value;
  if (!token) return { ok: false, error: "Sign in required" };
  try {
    const response = await fetch(`${API_URL}${path}`, {
      method,
      cache: "no-store",
      headers: {
        authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, error: errorMessage(payload, response.status) };
    return { ok: true, body: payload };
  } catch {
    return { ok: false, error: "The server did not respond" };
  }
}

export async function signedIn(): Promise<boolean> {
  const token = (await cookies()).get("dk_access")?.value;
  return Boolean(token);
}

/** Server-side failures (5xx) get a plain message; the details go to the server log. */
const SERVER_TROUBLE = "Something went wrong on our side. Try again in a minute.";

function errorMessage(body: unknown, status = 400): string {
  const raw =
    isRecord(body) && typeof body.error === "string" && body.error.length > 0 ? body.error : "";
  if (status >= 500) {
    if (raw) console.error(`API ${status}: ${raw}`);
    return SERVER_TROUBLE;
  }
  return raw || "Request failed";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
