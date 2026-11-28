"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { continueLogin, type LoginState } from "./actions";

const initial: LoginState = {
  step: "phone",
  phone: "",
  mfaToken: "",
  error: "",
  devCode: "",
};

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const signup = params.get("mode") === "signup";
  const [state, action, pending] = useActionState(continueLogin, initial);
  const label =
    state.step === "phone"
      ? signup
        ? "Create account"
        : "Send code"
      : state.step === "totp"
        ? "Confirm"
        : "Sign in";
  const query = new URLSearchParams();
  if (next) query.set("next", next);
  const signInHref = query.size ? `/login?${query}` : "/login";
  const signUpQuery = new URLSearchParams(query);
  signUpQuery.set("mode", "signup");
  const signUpHref = `/login?${signUpQuery}`;

  return (
    <>
      <p className="text-sm font-semibold tracking-[0.16em] text-blue uppercase">
        {signup ? "Sign up" : "Sign in"}
      </p>
      <h1 className="text-4xl font-semibold text-navy">
        {signup ? "Create your account" : "Your phone is the key"}
      </h1>
      <p className="text-lg leading-7 text-navy/80">
        {signup
          ? "Enter your mobile number. We text a 6-digit code and open a customer account. A 10-digit number uses the India code."
          : "We text a 6-digit code. A 10-digit mobile number uses the India code."}
      </p>
      <nav className="flex gap-2" aria-label="Account">
        <Link
          href={signInHref}
          aria-current={signup ? undefined : "page"}
          className={`inline-flex min-h-12 items-center rounded-full px-4 text-base font-semibold ${
            signup ? "border border-line bg-white text-navy" : "bg-navy text-white"
          }`}
        >
          Sign in
        </Link>
        <Link
          href={signUpHref}
          aria-current={signup ? "page" : undefined}
          className={`inline-flex min-h-12 items-center rounded-full px-4 text-base font-semibold ${
            signup ? "bg-navy text-white" : "border border-line bg-white text-navy"
          }`}
        >
          Create account
        </Link>
      </nav>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="step" value={state.step} />
        <input type="hidden" name="mfaToken" value={state.mfaToken} />
        {state.step === "phone" ? (
          <label className="flex flex-col gap-2 text-base font-semibold text-navy">
            Phone
            <input
              key={`${state.phone}:${state.error}`}
              name="phone"
              defaultValue={state.phone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              placeholder="98765 43210"
              className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg font-normal"
            />
          </label>
        ) : (
          <>
            <input type="hidden" name="phone" value={state.phone} />
            <p className="text-lg text-navy/80">Code sent to {state.phone}</p>
            <label className="flex flex-col gap-2 text-base font-semibold text-navy">
              {state.step === "totp" ? "Authenticator code" : "SMS code"}
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                required
                defaultValue={state.devCode}
                className="min-h-14 rounded-2xl border border-navy/20 px-4 text-lg font-normal tracking-[0.3em]"
              />
              {state.devCode ? (
                <p className="text-base font-semibold text-navy">
                  Development code {state.devCode}
                </p>
              ) : null}
            </label>
          </>
        )}
        {state.error ? (
          <p role="alert" className="text-base font-semibold text-red-700">
            {state.error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-14 items-center justify-center rounded-[10px] bg-blue px-5 text-lg font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Please wait" : label}
        </button>
      </form>
    </>
  );
}
