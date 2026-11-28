import { roleSchema, type Role } from "@drivekhom/shared";

export type ApiUser = {
  id: string;
  phone: string;
  name: string;
  role: Role;
};

export type SessionTokens = {
  user: ApiUser;
  accessToken: string;
  refreshToken: string;
  refreshMaxAge: number;
  accessExpiresIn: number;
};

export type LoginResult =
  { kind: "mfa"; mfaToken: string } | ({ kind: "session" } & SessionTokens);

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

const API_URL = process.env.API_URL ?? "http://localhost:4000";

export async function requestOtp(
  phone: string,
): Promise<ApiResult<{ expiresIn: number; devCode?: string }>> {
  const result = await post("/auth/otp/request", { phone });
  if (!result.ok) return { ok: false, error: errorMessage(result.body) };
  if (!isRecord(result.body) || typeof result.body.expiresIn !== "number") {
    return { ok: false, error: "Unexpected login response" };
  }
  const devCode =
    typeof result.body.devCode === "string" && /^\d{6}$/.test(result.body.devCode)
      ? result.body.devCode
      : undefined;
  return { ok: true, data: { expiresIn: result.body.expiresIn, devCode } };
}

export async function verifyOtp(
  phone: string,
  code: string,
): Promise<ApiResult<LoginResult>> {
  return readLogin(await post("/auth/otp/verify", { phone, code, client: "web" }));
}

export async function verifyTotp(
  mfaToken: string,
  code: string,
): Promise<ApiResult<SessionTokens>> {
  const result = await readLogin(
    await post("/auth/totp", { mfaToken, code, client: "web" }),
  );
  if (!result.ok) return result;
  if (result.data.kind !== "session")
    return { ok: false, error: "Unexpected login response" };
  return { ok: true, data: result.data };
}

export async function refreshSession(
  refreshToken: string,
  origin: string,
): Promise<ApiResult<SessionTokens>> {
  const result = await readLogin(
    await post("/auth/refresh", { client: "web" }, { refreshToken, origin }),
  );
  if (!result.ok) return result;
  if (result.data.kind !== "session")
    return { ok: false, error: "Unexpected login response" };
  return { ok: true, data: result.data };
}

export async function logout(refreshToken: string, origin: string): Promise<void> {
  await post("/auth/logout", { client: "web" }, { refreshToken, origin });
}

type Raw = {
  ok: boolean;
  body: unknown;
  refreshToken?: string;
  refreshMaxAge?: number;
};

async function post(
  path: string,
  payload: unknown,
  session?: { refreshToken: string; origin: string },
): Promise<Raw> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(session
          ? {
              origin: session.origin,
              cookie: `dk_refresh=${encodeURIComponent(session.refreshToken)}`,
            }
          : {}),
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, body: { error: "The server did not respond" } };
  }
  if (response.status === 204) return { ok: true, body: null };
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const refresh = refreshCookie(response.headers.getSetCookie());
  return {
    ok: response.ok,
    body,
    refreshToken: refresh?.value,
    refreshMaxAge: refresh?.maxAge,
  };
}

function readLogin(result: Raw): ApiResult<LoginResult> {
  if (!result.ok) return { ok: false, error: errorMessage(result.body) };
  if (!isRecord(result.body)) return { ok: false, error: "Unexpected login response" };
  if (
    result.body.secondFactorRequired === true &&
    typeof result.body.mfaToken === "string"
  ) {
    return { ok: true, data: { kind: "mfa", mfaToken: result.body.mfaToken } };
  }
  const user = readUser(result.body.user);
  if (!user || typeof result.body.accessToken !== "string" || !result.refreshToken) {
    return { ok: false, error: "Unexpected login response" };
  }
  return {
    ok: true,
    data: {
      kind: "session",
      user,
      accessToken: result.body.accessToken,
      refreshToken: result.refreshToken,
      refreshMaxAge: result.refreshMaxAge ?? 60 * 60 * 24 * 30,
      accessExpiresIn:
        typeof result.body.accessExpiresIn === "number"
          ? result.body.accessExpiresIn
          : 900,
    },
  };
}

function readUser(value: unknown): ApiUser | null {
  if (!isRecord(value)) return null;
  const role = roleSchema.safeParse(value.role);
  if (
    !role.success ||
    typeof value.id !== "string" ||
    typeof value.phone !== "string" ||
    typeof value.name !== "string"
  ) {
    return null;
  }
  return { id: value.id, phone: value.phone, name: value.name, role: role.data };
}

function refreshCookie(lines: string[]): { value: string; maxAge: number } | undefined {
  for (const line of lines) {
    const parts = line.split(";").map((part) => part.trim());
    const pair = parts[0] ?? "";
    const eq = pair.indexOf("=");
    if (eq === -1 || pair.slice(0, eq) !== "dk_refresh") continue;
    const maxAge = parts
      .map((part) => /^max-age=(\d+)$/i.exec(part)?.[1])
      .find((value) => value !== undefined);
    return {
      value: decodeURIComponent(pair.slice(eq + 1)),
      maxAge: maxAge ? Number(maxAge) : 60 * 60 * 24 * 30,
    };
  }
  return undefined;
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
