import { cookies } from "next/headers";

const API_URL = process.env.API_URL ?? "http://localhost:4000";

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
    if (!response.ok) return { ok: false, error: errorMessage(payload) };
    return { ok: true, body: payload };
  } catch {
    return { ok: false, error: "The server did not respond" };
  }
}

export async function signedIn(): Promise<boolean> {
  const token = (await cookies()).get("dk_access")?.value;
  return Boolean(token);
}

function errorMessage(body: unknown): string {
  if (isRecord(body) && typeof body.error === "string" && body.error.length > 0) {
    return body.error;
  }
  return "Request failed";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
