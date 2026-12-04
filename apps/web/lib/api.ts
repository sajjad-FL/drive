import { roleSchema, type Role } from "@drivekhom/shared";
import { API_URL } from "./api-url";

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

export type CodeSent = { expiresIn: number; devCode?: string };

export async function requestOtp(phone: string): Promise<ApiResult<CodeSent>> {
  return readCodeSent(await post("/auth/otp/request", { phone }));
}

/** Sign-up step one: the API checks the number is free and texts it a code. */
export async function startSignUp(phone: string): Promise<ApiResult<CodeSent>> {
  return readCodeSent(await post("/auth/signup/start", { phone }));
}

async function readCodeSent(result: Awaited<ReturnType<typeof post>>): Promise<ApiResult<CodeSent>> {
  if (!result.ok) return { ok: false, error: errorMessage(result.body, result.status) };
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

export async function signUp(
  name: string,
  phone: string,
  password: string,
  code: string,
): Promise<ApiResult<LoginResult>> {
  return readLogin(await post("/auth/signup", { name, phone, password, code, client: "web" }));
}

export async function signInWithPassword(
  phone: string,
  password: string,
): Promise<ApiResult<LoginResult>> {
  return readLogin(await post("/auth/password", { phone, password, client: "web" }));
}

export async function resetPassword(
  phone: string,
  code: string,
  password: string,
): Promise<ApiResult<LoginResult>> {
  return readLogin(
    await post("/auth/password/reset", { phone, code, password, client: "web" }),
  );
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
  status?: number;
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
    return { ok: false, status: 503, body: { error: "The server did not respond" } };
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
    status: response.status,
    body,
    refreshToken: refresh?.value,
    refreshMaxAge: refresh?.maxAge,
  };
}

function readLogin(result: Raw): ApiResult<LoginResult> {
  if (!result.ok) return { ok: false, error: errorMessage(result.body, result.status) };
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
