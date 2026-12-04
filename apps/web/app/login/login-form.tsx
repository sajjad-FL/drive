"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { continueLogin, type LoginMode, type LoginState } from "./actions";

const initial: LoginState = {
  step: "form",
  name: "",
  phone: "",
  password: "",
  sends: 0,
  mfaToken: "",
  error: "",
  devCode: "",
};

export function LoginForm() {
  const params = useSearchParams();
  const raw = params.get("mode");
  const mode: LoginMode = raw === "signup" || raw === "forgot" ? raw : "signin";
  // Switching mode or restarting starts the form over.
  const [attempt, setAttempt] = useState(0);
  return (
    <LoginSteps
      key={`${mode}:${attempt}`}
      mode={mode}
      onRestart={() => setAttempt((count) => count + 1)}
    />
  );
}

const COPY: Record<LoginMode, { title: string; text: string; button: string }> = {
  signin: {
    title: "Sign in to Dwijo",
    text: "Use your phone number and password.",
    button: "Sign in",
  },
  signup: {
    title: "Create your account",
    text: "Your name, phone number and a password. We text a code to confirm your phone.",
    button: "Continue",
  },
  forgot: {
    title: "Reset your password",
    text: "We text a 6-digit code to your phone. Then choose a new password.",
    button: "Send code",
  },
};

function LoginSteps({ mode, onRestart }: { mode: LoginMode; onRestart: () => void }) {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, action, pending] = useActionState(continueLogin, initial);
  const onForm = state.step === "form";

  const link = (target: LoginMode) => {
    const query = new URLSearchParams();
    if (target !== "signin") query.set("mode", target);
    if (next) query.set("next", next);
    return query.size ? `/login?${query}` : "/login";
  };

  const verifying = state.step === "verify";
  const title =
    state.step === "totp"
      ? "Confirm it is you"
      : state.step === "reset"
        ? "Choose a new password"
        : verifying
          ? "Verify your phone"
          : COPY[mode].title;
  const label =
    state.step === "totp"
      ? "Confirm"
      : state.step === "reset"
        ? "Save and sign in"
        : verifying
          ? "Verify and create account"
          : COPY[mode].button;

  return (
    <>
      {onForm && mode !== "forgot" ? (
        <nav
          className="grid grid-cols-2 gap-1 rounded-2xl border border-[#dfe7f5] bg-mist p-1"
          aria-label="Account"
        >
          <ModeTab href={link("signin")} current={mode === "signin"}>
            Sign in
          </ModeTab>
          <ModeTab href={link("signup")} current={mode === "signup"}>
            Create account
          </ModeTab>
        </nav>
      ) : null}

      <div className="flex flex-col gap-2">
        {mode === "signup" && (onForm || verifying) ? (
          <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-blue uppercase">
            <span className="flex gap-1" aria-hidden="true">
              <span className="h-1.5 w-6 rounded-full bg-blue" />
              <span className={`h-1.5 w-6 rounded-full ${verifying ? "bg-blue" : "bg-sky-line"}`} />
            </span>
            Step {verifying ? 2 : 1} of 2
          </p>
        ) : null}
        <h1 className="text-[1.75rem] font-black text-navy sm:text-[2rem]">{title}</h1>
        <p className="text-[0.9375rem] leading-6 text-muted">
          {state.step === "totp" ? (
            "Use the 6-digit code from your authenticator app."
          ) : state.step === "reset" ? (
            <>
              Code sent to <span className="font-semibold text-navy">{state.phone}</span>
            </>
          ) : verifying ? (
            <>
              Hi {state.name.split(" ")[0]}, we sent a 6-digit code to{" "}
              <span className="font-semibold text-navy">{state.phone}</span>. Enter it to
              finish making your account.
            </>
          ) : (
            COPY[mode].text
          )}
        </p>
      </div>

      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="mode" value={mode} />
        {onForm ? (
          <>
            {mode === "signup" ? (
              <TextField
                label="Full name"
                name="name"
                autoComplete="name"
                placeholder="As on your driving licence"
                defaultValue={state.name}
                invalid={Boolean(state.error)}
                icon={
                  <>
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21a8 8 0 0 1 16 0" />
                  </>
                }
              />
            ) : null}
            <PhoneField
              key={`${state.phone}:${state.error}`}
              value={state.phone}
              invalid={Boolean(state.error)}
            />
            {mode !== "forgot" ? (
              <PasswordField
                label="Password"
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                hint={mode === "signup" ? "At least 8 characters" : undefined}
                invalid={Boolean(state.error)}
                aside={
                  mode === "signin" ? (
                    <Link
                      href={link("forgot")}
                      className="text-sm font-semibold text-blue hover:underline"
                    >
                      Forgot password?
                    </Link>
                  ) : null
                }
              />
            ) : null}
          </>
        ) : (
          <>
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
            {state.step === "reset" ? (
              <PasswordField
                label="New password"
                autoComplete="new-password"
                hint="At least 8 characters"
                invalid={Boolean(state.error)}
              />
            ) : null}
          </>
        )}
        {state.error ? (
          <p
            id="login-error"
            role="alert"
            className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {state.error}
          </p>
        ) : null}
        <button
          type="submit"
          name="intent"
          value="go"
          disabled={pending}
          aria-busy={pending}
          className="mt-1 inline-flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-linear-to-r from-[#1a7bff] via-[#0a5ff0] to-[#2f4fe0] px-5 text-[1.0625rem] font-bold text-white shadow-[0_10px_24px_-8px_rgba(7,85,232,0.6)] hover:brightness-110 disabled:opacity-60 disabled:shadow-none"
        >
          {pending ? "Please wait…" : label}
          {pending ? null : (
            <Glyph>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </Glyph>
          )}
        </button>
        {verifying ? (
          <div className="flex flex-col items-center gap-1">
            <ResendButton key={state.sends} disabled={pending} />
            <button
              type="submit"
              name="intent"
              value="edit"
              formNoValidate
              disabled={pending}
              className="inline-flex min-h-11 items-center justify-center px-3 text-[0.9375rem] font-semibold text-muted hover:text-navy hover:underline"
            >
              Edit name or number
            </button>
          </div>
        ) : onForm ? (
          mode === "forgot" ? (
            <Link
              href={link("signin")}
              className="inline-flex min-h-11 items-center justify-center self-center px-3 text-[0.9375rem] font-semibold text-blue hover:underline"
            >
              Back to sign in
            </Link>
          ) : null
        ) : (
          <button
            type="button"
            onClick={onRestart}
            disabled={pending}
            className="inline-flex min-h-11 items-center justify-center self-center px-3 text-[0.9375rem] font-semibold text-blue hover:underline"
          >
            {state.step === "reset" ? "Use a different number" : "Start again"}
          </button>
        )}
      </form>
      {onForm && mode !== "forgot" ? (
        next === "/partner" ? (
          <p className="border-t border-[#dfe7f5] pt-4 text-center text-sm text-muted">
            {mode === "signup"
              ? "After creating your account, you\u2019ll continue to partner & dealer registration."
              : "After signing in, you\u2019ll continue to partner & dealer registration."}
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

const fieldShell = (invalid: boolean) =>
  `flex min-h-14 items-center rounded-[14px] border bg-white focus-within:border-blue focus-within:ring-4 focus-within:ring-blue/10 ${
    invalid ? "border-red-300" : "border-[#dfe7f5] hover:border-[#9fc0fb]"
  }`;
const fieldInput =
  "min-h-13! w-full min-w-0 flex-1 border-0! bg-transparent! px-3! text-[1.0625rem]! font-semibold! shadow-none! placeholder:font-normal placeholder:text-muted/60";

function TextField({
  label,
  name,
  autoComplete,
  placeholder,
  defaultValue,
  invalid,
  icon,
}: {
  label: string;
  name: string;
  autoComplete: string;
  placeholder: string;
  defaultValue: string;
  invalid: boolean;
  icon: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2 text-[0.9375rem] font-semibold text-navy">
      {label}
      <span className={fieldShell(invalid)}>
        <span aria-hidden="true" className="pl-4 text-blue">
          <Glyph>{icon}</Glyph>
        </span>
        <input
          name={name}
          autoComplete={autoComplete}
          required
          minLength={2}
          maxLength={80}
          placeholder={placeholder}
          defaultValue={defaultValue}
          aria-invalid={invalid}
          aria-describedby={invalid ? "login-error" : undefined}
          className={fieldInput}
        />
      </span>
    </label>
  );
}

function PasswordField({
  label,
  autoComplete,
  hint,
  invalid,
  aside,
}: {
  label: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  invalid: boolean;
  aside?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <span className="flex items-center justify-between">
        <label htmlFor="login-password" className="text-[0.9375rem] font-semibold text-navy">
          {label}
        </label>
        {aside}
      </span>
      <span className={fieldShell(invalid)}>
        <span aria-hidden="true" className="pl-4 text-blue">
          <Glyph>
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </Glyph>
        </span>
        <input
          id="login-password"
          name="password"
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={autoComplete === "new-password" ? 8 : undefined}
          maxLength={128}
          placeholder={autoComplete === "new-password" ? "Choose a password" : "Your password"}
          aria-invalid={invalid}
          aria-describedby={hint ? "password-hint" : invalid ? "login-error" : undefined}
          className={fieldInput}
        />
        <button
          type="button"
          onClick={() => setShown((value) => !value)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl border-0! bg-transparent! text-muted shadow-none! hover:text-navy"
        >
          <Glyph>
            {shown ? (
              <>
                <path d="M3 3l18 18" />
                <path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3.2 3.8M6.6 7.6C4.3 9.2 3 12 3 12s4 6 9 6a9 9 0 0 0 4.2-1" />
              </>
            ) : (
              <>
                <path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6Z" />
                <circle cx="12" cy="12" r="2.5" />
              </>
            )}
          </Glyph>
        </button>
      </span>
      {hint ? (
        <span id="password-hint" className="text-[0.8125rem] text-muted">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

const RESEND_SECONDS = 60;

/** Sends a new code, after a short wait so the SMS limit isn't hit by accident. */
function ResendButton({ disabled }: { disabled: boolean }) {
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) window.clearInterval(timer);
        return Math.max(0, value - 1);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <button
      type="submit"
      name="intent"
      value="resend"
      formNoValidate
      disabled={disabled || left > 0}
      className="inline-flex min-h-11 items-center justify-center px-3 text-[0.9375rem] font-semibold text-blue hover:underline disabled:text-muted disabled:no-underline"
    >
      {left > 0 ? `Didn’t get it? Send again in 0:${String(left).padStart(2, "0")}` : "Send a new code"}
    </button>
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
      <span className={fieldShell(invalid)}>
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
