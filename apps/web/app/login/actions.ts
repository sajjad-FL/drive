"use server";

import { redirect } from "next/navigation";
import { PASSWORD_MIN } from "@drivekhom/shared";
import { destination } from "../../lib/access";
import {
  logout,
  requestOtp,
  resetPassword,
  signInWithPassword,
  signUp,
  startSignUp,
  verifyTotp,
  type LoginResult,
} from "../../lib/api";
import type { ApiResult } from "../../lib/api";
import { normalizePhone } from "../../lib/phone";
import {
  clearSession,
  refreshCookie,
  requestOrigin,
  writeSession,
} from "../../lib/session";

export type LoginMode = "signin" | "signup" | "forgot";

export type LoginState = {
  /**
   * form: the first screen. verify: the SMS code that proves a new account's phone.
   * reset: code and new password. totp: admin's second step.
   */
  step: "form" | "verify" | "reset" | "totp";
  name: string;
  phone: string;
  /** Held from the sign-up form until the phone is verified, then dropped. */
  password: string;
  /** Counts the codes sent, so the resend timer starts over after each. */
  sends: number;
  mfaToken: string;
  error: string;
  devCode: string;
};

export async function continueLogin(
  previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const read = (key: string) => String(formData.get(key) ?? "");
  const mode = readMode(read("mode"));
  const step = previous.step;
  const next = read("next");
  const name = read("name").trim();
  const entered = read("phone");
  const password = read("password");
  const kept: LoginState = { ...previous, name, phone: entered || previous.phone };
  const fail = (error: string, patch: Partial<LoginState> = {}): LoginState => ({
    ...previous,
    name,
    phone: entered || previous.phone,
    error,
    ...patch,
  });

  if (step === "totp") {
    const code = read("code");
    if (!/^\d{6}$/.test(code)) return fail("Enter the 6-digit code");
    const checked = await verifyTotp(previous.mfaToken, code);
    if (!checked.ok) return fail(checked.error);
    await writeSession(checked.data);
    redirect(destination(checked.data.user.role, next));
  }

  if (step === "verify") {
    const intent = read("intent");
    if (intent === "edit") {
      return { ...previous, step: "form", password: "", error: "", devCode: "" };
    }
    if (intent === "resend") {
      const sent = await startSignUp(previous.phone);
      if (!sent.ok) return { ...previous, error: sent.error };
      return {
        ...previous,
        error: "",
        devCode: sent.data.devCode ?? "",
        sends: previous.sends + 1,
      };
    }
    const code = read("code");
    if (!/^\d{6}$/.test(code)) return { ...previous, error: "Enter the 6-digit code" };
    const created = await signUp(previous.name, previous.phone, previous.password, code);
    if (!created.ok) return { ...previous, error: created.error };
    return finish(created, next, { ...previous, password: "" }, previous.phone);
  }

  const phone = normalizePhone(step === "reset" ? previous.phone : entered);
  if (!phone) return fail("Enter a phone number");

  if (mode === "signup") {
    if (name.length < 2) return fail("Enter your full name");
    if (password.length < PASSWORD_MIN) {
      return fail(`Use at least ${PASSWORD_MIN} characters for the password`);
    }
    // The account is made only after the phone proves it is theirs.
    const sent = await startSignUp(phone);
    if (!sent.ok) return fail(sent.error);
    return {
      ...previous,
      step: "verify",
      name,
      phone,
      password,
      error: "",
      devCode: sent.data.devCode ?? "",
      sends: previous.sends + 1,
    };
  }

  if (mode === "forgot") {
    if (step === "form") {
      const sent = await requestOtp(phone);
      if (!sent.ok) return fail(sent.error);
      return {
        ...previous,
        step: "reset",
        phone,
        error: "",
        devCode: sent.data.devCode ?? "",
        sends: previous.sends + 1,
      };
    }
    const code = read("code");
    if (!/^\d{6}$/.test(code)) return fail("Enter the 6-digit code", { phone });
    if (password.length < PASSWORD_MIN) {
      return fail(`Use at least ${PASSWORD_MIN} characters for the password`, { phone });
    }
    return finish(await resetPassword(phone, code, password), next, kept, phone);
  }

  if (!password) return fail("Enter your password");
  return finish(await signInWithPassword(phone, password), next, kept, phone);
}

/** Opens the session, or moves an admin on to the authenticator code. */
async function finish(
  result: ApiResult<LoginResult>,
  next: string,
  /** The form as typed, kept when the attempt fails. */
  previous: LoginState,
  phone: string,
): Promise<LoginState> {
  if (!result.ok) return { ...previous, error: result.error };
  if (result.data.kind === "mfa") {
    return { ...previous, step: "totp", phone, mfaToken: result.data.mfaToken, error: "" };
  }
  await writeSession(result.data);
  redirect(destination(result.data.user.role, next));
}

function readMode(value: string): LoginMode {
  return value === "signup" || value === "forgot" ? value : "signin";
}

export async function signOut(): Promise<void> {
  const refresh = await refreshCookie();
  if (refresh) await logout(refresh, await requestOrigin());
  await clearSession();
  redirect("/login");
}
