"use client";

import { useActionState, useState, type ReactNode } from "react";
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
  // A new key starts over at the phone step.
  const [attempt, setAttempt] = useState(0);
  return <LoginSteps key={attempt} onRestart={() => setAttempt((count) => count + 1)} />;
}

function LoginSteps({ onRestart }: { onRestart: () => void }) {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const signup = params.get("mode") === "signup";
  const [state, action, pending] = useActionState(continueLogin, initial);
  const onPhone = state.step === "phone";

  const query = new URLSearchParams();
  if (next) query.set("next", next);
  const signInHref = query.size ? `/login?${query}` : "/login";
  const signUpQuery = new URLSearchParams(query);
  signUpQuery.set("mode", "signup");
  const signUpHref = `/login?${signUpQuery}`;

  const title = onPhone
    ? signup
      ? "Create your account"
      : "Sign in to Dwijo"
    : state.step === "totp"
      ? "Confirm it is you"
      : "Enter your code";
  const label = onPhone
    ? "Send code"
    : state.step === "totp"
      ? "Confirm"
      : signup
        ? "Create account"
        : "Sign in";

  return (
    <>
      {onPhone ? (
        <nav
          className="grid grid-cols-2 gap-1 rounded-2xl border border-[#dfe7f5] bg-mist p-1"
          aria-label="Account"
        >
          <ModeTab href={signInHref} current={!signup}>
            Sign in
          </ModeTab>
          <ModeTab href={signUpHref} current={signup}>
            Create account
          </ModeTab>
        </nav>
      ) : null}

      <div className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-black text-navy sm:text-[2rem]">{title}</h1>
        <p className="text-[0.9375rem] leading-6 text-muted">
          {onPhone ? (
            "We text a 6-digit code to your mobile number."
          ) : state.step === "totp" ? (
            "Use the 6-digit code from your authenticator app."
          ) : (
            <>
              Sent to <span className="font-semibold text-navy">{state.phone}</span>
            </>
          )}
        </p>
      </div>

      <form action={action} className="flex flex-col gap-5">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="step" value={state.step} />
        <input type="hidden" name="mfaToken" value={state.mfaToken} />
        {onPhone ? (
          <PhoneField key={`${state.phone}:${state.error}`} value={state.phone} invalid={Boolean(state.error)} />
        ) : (
          <>
            <input type="hidden" name="phone" value={state.phone} />
            <label className="flex flex-col gap-2 text-[0.9375rem] font-semibold text-navy">
              {state.step === "totp" ? "Authenticator code" : "SMS code"}
              <input
                key={state.step}
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                autoFocus
                placeholder="••••••"
                defaultValue={state.devCode}
                aria-invalid={Boolean(state.error)}
                aria-describedby={state.error ? "login-error" : undefined}
                className="min-h-14! w-full rounded-[14px]! border-[#dfe7f5]! pl-[calc(0.875rem+0.35em)]! text-center text-2xl! font-bold! tracking-[0.35em]! placeholder:text-muted/35"
              />
            </label>
            {state.devCode ? (
              <div className="-mt-1 flex items-center justify-between rounded-xl border border-blue/25 bg-blue/5 px-4 py-2.5 text-sm">
                <span className="font-medium text-navy">Verification code</span>
                <span className="font-mono text-base font-bold tracking-widest text-blue">
                  {state.devCode}
                </span>
              </div>
            ) : null}
          </>
        )}
        {state.error ? (
          <p
            id="login-error"
            role="alert"
            className="-mt-1 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {state.error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending}
          className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-5 text-[1.0625rem] font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:brightness-110 disabled:opacity-60 disabled:shadow-none"
        >
          {pending ? "Please wait…" : label}
          {pending ? null : (
            <Glyph>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </Glyph>
          )}
        </button>
        {onPhone ? null : (
          <button
            type="button"
            onClick={onRestart}
            disabled={pending}
            className="inline-flex min-h-11 items-center justify-center self-center px-3 text-[0.9375rem] font-semibold text-blue hover:underline"
          >
            Use a different number
          </button>
        )}
      </form>
      {onPhone ? (
        next === "/partner" ? (
          <p className="border-t border-[#dfe7f5] pt-4 text-center text-sm text-muted">
            After verifying your number, you&apos;ll continue to partner &amp; dealer
            registration.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-2 border-t border-[#dfe7f5] pt-4 text-center">
            <p className="text-sm text-muted">Own a rental shop?</p>
            <Link
              href="/login?mode=signup&next=%2Fpartner"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#dfe7f5] bg-mist px-4 text-[0.9375rem] font-semibold text-navy transition hover:border-blue/40 hover:text-blue"
            >
              Register as a partner or dealer
            </Link>
          </div>
        )
      ) : null}
    </>
  );
}

function ModeTab({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-current={current ? "page" : undefined}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl px-2 text-[0.9375rem] font-semibold whitespace-nowrap ${
        current
          ? "bg-white text-blue shadow-[0_4px_14px_rgba(9,38,91,0.12)]"
          : "text-muted hover:text-navy"
      }`}
    >
      {children}
    </Link>
  );
}

function PhoneField({ value, invalid }: { value: string; invalid: boolean }) {
  // A number typed with its own country code does not get the +91.
  const [international, setInternational] = useState(value.trim().startsWith("+"));
  return (
    <label className="flex flex-col gap-2 text-[0.9375rem] font-semibold text-navy">
      Phone
      <span
        className={`flex min-h-14 items-center rounded-[14px] border bg-white focus-within:border-blue focus-within:ring-4 focus-within:ring-blue/10 ${
          invalid ? "border-red-300" : "border-[#dfe7f5] hover:border-[#9fc0fb]"
        }`}
      >
        <span aria-hidden="true" className="flex items-center gap-2 pl-4 text-blue">
          <Glyph>
            <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
            <path d="M11 18.5h2" />
          </Glyph>
          {international ? null : (
            <span className="border-r border-[#dfe7f5] pr-3 text-[1.0625rem] font-semibold text-navy">
              +91
            </span>
          )}
        </span>
        <input
          name="phone"
          defaultValue={value}
          onChange={(event) => setInternational(event.target.value.trim().startsWith("+"))}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="98765 43210"
          aria-invalid={invalid}
          aria-describedby={invalid ? "login-error" : undefined}
          className="min-h-13! w-full min-w-0 flex-1 border-0! bg-transparent! px-3! text-[1.0625rem]! font-semibold! shadow-none! placeholder:font-normal placeholder:text-muted/60"
        />
      </span>
    </label>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
