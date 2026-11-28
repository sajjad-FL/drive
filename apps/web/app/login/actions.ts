"use server";

import { redirect } from "next/navigation";
import { destination } from "../../lib/access";
import { logout, requestOtp, verifyOtp, verifyTotp } from "../../lib/api";
import { normalizePhone } from "../../lib/phone";
import {
  clearSession,
  refreshCookie,
  requestOrigin,
  writeSession,
} from "../../lib/session";

export type LoginState = {
  step: "phone" | "code" | "totp";
  phone: string;
  mfaToken: string;
  error: string;
  devCode: string;
};

export async function continueLogin(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const entered = String(formData.get("phone") ?? "");
  const phone = normalizePhone(entered);
  const step = formData.get("step");
  const next = String(formData.get("next") ?? "");
  if (!phone) {
    return {
      step: "phone",
      phone: entered,
      mfaToken: "",
      error: "Enter a phone number",
      devCode: "",
    };
  }
  if (step === "phone") {
    const sent = await requestOtp(phone);
    if (!sent.ok) {
      return {
        step: "phone",
        phone: entered,
        mfaToken: "",
        error: sent.error,
        devCode: "",
      };
    }
    return {
      step: "code",
      phone,
      mfaToken: "",
      error: "",
      devCode: sent.data.devCode ?? "",
    };
  }

  const code = String(formData.get("code") ?? "");
  const mfaToken = String(formData.get("mfaToken") ?? "");
  if (!/^\d{6}$/.test(code)) {
    return {
      step: step === "totp" ? "totp" : "code",
      phone,
      mfaToken,
      error: "Enter the 6-digit code",
      devCode: _previous.devCode,
    };
  }
  if (step === "totp") {
    const checked = await verifyTotp(mfaToken, code);
    if (!checked.ok) {
      return { step: "totp", phone, mfaToken, error: checked.error, devCode: "" };
    }
    await writeSession(checked.data);
    redirect(destination(checked.data.user.role, next));
  }

  const checked = await verifyOtp(phone, code);
  if (!checked.ok) {
    return {
      step: "code",
      phone,
      mfaToken: "",
      error: checked.error,
      devCode: _previous.devCode,
    };
  }
  if (checked.data.kind === "mfa") {
    return {
      step: "totp",
      phone,
      mfaToken: checked.data.mfaToken,
      error: "",
      devCode: "",
    };
  }
  await writeSession(checked.data);
  redirect(destination(checked.data.user.role, next));
}

export async function signOut(): Promise<void> {
  const refresh = await refreshCookie();
  if (refresh) await logout(refresh, await requestOrigin());
  await clearSession();
  redirect("/login");
}
