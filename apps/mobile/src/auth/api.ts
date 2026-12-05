import {
  mfaChallengeSchema,
  mobileSessionResponseSchema,
  otpCodeSchema,
  type SessionUser,
} from "@drivekhom/shared";
import { publicConfig } from "@/config";
import { t } from "@/i18n";
import { currentPushToken, forgetPushToken } from "@/push";
import {
  clearMobileSession,
  getAccessToken,
  readRefreshToken,
  saveMobileSession,
} from "./session";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly offline = false,
  ) {
    super(message);
  }
}

type VerifyResult =
  { kind: "session"; user: SessionUser } | { kind: "mfa"; mfaToken: string };

export async function requestOtp(phone: string): Promise<void> {
  await apiJson("/auth/otp/request", { method: "POST", body: { phone } });
}

/** Sign-up step one: the number must be free, then it gets a code by SMS. */
export async function startSignUp(phone: string): Promise<void> {
  await apiJson("/auth/signup/start", { method: "POST", body: { phone } });
}

/** Sign-up step two: the account is made only once the texted code is right. */
export async function signUp(input: {
  name: string;
  phone: string;
  password: string;
  code: string;
}): Promise<VerifyResult> {
  return readVerify(
    await apiJson("/auth/signup", { method: "POST", body: { ...input, client: "mobile" } }),
  );
}

export async function signInWithPassword(phone: string, password: string): Promise<VerifyResult> {
  return readVerify(
    await apiJson("/auth/password", {
      method: "POST",
      body: { phone, password, client: "mobile" },
    }),
  );
}

export async function resetPassword(
  phone: string,
  code: string,
  password: string,
): Promise<VerifyResult> {
  return readVerify(
    await apiJson("/auth/password/reset", {
      method: "POST",
      body: { phone, code, password, client: "mobile" },
    }),
  );
}

export async function verifyOtp(phone: string, code: string): Promise<VerifyResult> {
  const json = await apiJson("/auth/otp/verify", {
    method: "POST",
    body: { phone, code, client: "mobile" },
  });
  return readVerify(json);
}

export async function verifyTotp(mfaToken: string, code: string): Promise<SessionUser> {
  const json = await apiJson("/auth/totp", {
    method: "POST",
    body: { mfaToken, code, client: "mobile" },
  });
  const session = mobileSessionResponseSchema.safeParse(json);
  if (!session.success) throw new ApiError(t("somethingWrong"), 200);
  await saveMobileSession(session.data);
  return session.data.user;
}

export async function restoreSession(
  offline: boolean,
): Promise<"in" | "out" | "offline" | "error"> {
  if (offline) return "offline";
  const refreshToken = await readRefreshToken();
  if (!refreshToken) return "out";
  try {
    const json = await apiJson("/auth/refresh", {
      method: "POST",
      body: { client: "mobile", refreshToken },
    });
    const session = mobileSessionResponseSchema.safeParse(json);
    if (!session.success) return "error";
    await saveMobileSession(session.data);
    return "in";
  } catch (error) {
    if (!(error instanceof ApiError)) return "error";
    if (error.offline) return "offline";
    if (error.status === 401) {
      await clearMobileSession();
      return "out";
    }
    return "error";
  }
}

export async function signOut(): Promise<void> {
  const refreshToken = await readRefreshToken();
  const pushToken = currentPushToken();
  try {
    if (refreshToken) {
      await apiJson("/auth/logout", {
        method: "POST",
        body: {
          client: "mobile",
          refreshToken,
          ...(pushToken ? { pushToken } : {}),
        },
      });
    }
  } catch {
    // A dead network still signs the phone out. The refresh token expires on its own.
    // ponytail: offline logout cannot clear the server token. The next sign-in overwrites it.
  }
  forgetPushToken();
  await clearMobileSession();
}

export function isSixDigitCode(code: string): boolean {
  return otpCodeSchema.safeParse(code).success;
}

async function readVerify(json: unknown): Promise<VerifyResult> {
  const mfa = mfaChallengeSchema.safeParse(json);
  if (mfa.success) return { kind: "mfa", mfaToken: mfa.data.mfaToken };
  const session = mobileSessionResponseSchema.safeParse(json);
  if (!session.success) throw new ApiError(t("somethingWrong"), 200);
  await saveMobileSession(session.data);
  return { kind: "session", user: session.data.user };
}

export async function apiJson(
  path: string,
  init: { method: string; body?: unknown; auth?: boolean },
): Promise<unknown> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (init.auth) {
    const token = getAccessToken();
    if (!token) throw new ApiError(t("signInAgain"), 401);
    headers.authorization = `Bearer ${token}`;
  }
  let response: Response;
  try {
    response = await fetch(`${publicConfig().apiUrl}${path}`, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError("offline", 0, true);
  }
  if (response.status === 204) return null;
  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      throw new ApiError(t("somethingWrong"), response.status);
    }
  }
  if (!response.ok) {
    const message =
      json &&
      typeof json === "object" &&
      "error" in json &&
      typeof json.error === "string"
        ? json.error
        : t("somethingWrong");
    throw new ApiError(message, response.status);
  }
  return json;
}
