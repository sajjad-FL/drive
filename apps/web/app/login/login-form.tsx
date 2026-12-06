"use client";

import { useActionState, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { uploadPrivate } from "../../lib/private-upload";
import {
  continueLogin,
  openShop,
  type LoginMode,
  type LoginState,
  type PaperFile,
} from "./actions";

const initial: LoginState = {
  step: "form",
  name: "",
  shopName: "",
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
  const dealer = mode === "signup" && next === "/partner";
  const [papers, setPapers] = useState<Partial<Record<PaperId, File>>>({});
  const [missing, setMissing] = useState("");

  const link = (target: LoginMode) => {
    const query = new URLSearchParams();
    if (target !== "signin") query.set("mode", target);
    if (next) query.set("next", next);
    return query.size ? `/login?${query}` : "/login";
  };

  const verifying = state.step === "verify";
  const title =
    state.step === "papers"
      ? "Setting up your shop"
      : state.step === "totp"
        ? "Confirm it is you"
        : state.step === "reset"
          ? "Choose a new password"
          : verifying
            ? "Verify your phone"
            : dealer
              ? "Register your shop"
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
              <span
                className={`h-1.5 w-6 rounded-full ${verifying ? "bg-blue" : "bg-sky-line"}`}
              />
            </span>
            Step {verifying ? 2 : 1} of 2
          </p>
        ) : null}
        <h1 className="text-[1.75rem] font-black text-navy sm:text-[2rem]">{title}</h1>
        <p className="text-[0.9375rem] leading-6 text-muted">
          {state.step === "papers" ? (
            "Your account is ready. We're uploading your shop papers now. Keep this page open."
          ) : state.step === "totp" ? (
            "Use the 6-digit code from your authenticator app."
          ) : state.step === "reset" ? (
            <>
              Code sent to <span className="font-semibold text-navy">{state.phone}</span>
            </>
          ) : verifying ? (
            <>
              Hi {state.name.split(" ")[0]}, we sent a 6-digit code to{" "}
              <span className="font-semibold text-navy">{state.phone}</span>. Enter it to
              finish making your {dealer ? "dealer account" : "account"}.
            </>
          ) : dealer ? (
            "Your details, your shop's papers and a password. We text a code to confirm your phone."
          ) : (
            COPY[mode].text
          )}
        </p>
      </div>

      {state.step === "papers" ? (
        <PaperUpload shopName={state.shopName} papers={papers} />
      ) : (
        <form
          action={action}
          onSubmit={(event) => {
            if (!dealer || !onForm) return;
            const gap = PAPERS.find((paper) => paper.required && !papers[paper.id]);
            if (gap) {
              event.preventDefault();
              setMissing(`Add a photo of your ${gap.label.toLowerCase()}`);
              return;
            }
            setMissing("");
          }}
          className="flex flex-col gap-4"
        >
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
              {dealer ? (
                <TextField
                  label="Shop name"
                  name="shopName"
                  autoComplete="organization"
                  placeholder="As customers will see it"
                  defaultValue={state.shopName}
                  invalid={Boolean(state.error)}
                  icon={
                    <>
                      <path d="M4 9.5 5.5 4h13L20 9.5" />
                      <path d="M4 9.5h16v1a3 3 0 0 1-5.3 1.9 3 3 0 0 1-4.4 0A3 3 0 0 1 4 10.5Z" />
                      <path d="M5.5 13v7h13v-7" />
                    </>
                  }
                />
              ) : null}
              {dealer ? (
                <fieldset className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[#dfe7f5] bg-mist/60 p-4">
                  <legend className="-ml-1 px-1 text-xs font-bold tracking-wide text-blue uppercase">
                    Shop papers
                  </legend>
                  <p className="-mt-1 text-sm leading-6 text-muted">
                    Clear photos or PDFs. Our team checks them before your shop goes live.
                  </p>
                  {PAPERS.map((paper) => (
                    <PaperPicker
                      key={paper.id}
                      paper={paper}
                      file={papers[paper.id]}
                      onPick={(file) =>
                        setPapers((now) => ({ ...now, [paper.id]: file }))
                      }
                    />
                  ))}
                </fieldset>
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
          {missing || state.error ? (
            <p
              id="login-error"
              role="alert"
              className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
            >
              {missing || state.error}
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
      )}
      {onForm && mode !== "forgot" ? (
        next === "/partner" ? (
          <p className="border-t border-[#dfe7f5] pt-4 text-center text-sm text-muted">
            {mode === "signup"
              ? "Your shop goes to Dwijo for a check. It opens once we approve it."
              : "Sign in with your dealer account to open your shop."}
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
  maxLength = 80,
  inputMode,
  hint,
  optional = false,
  uppercase = false,
}: {
  label: string;
  name: string;
  autoComplete: string;
  placeholder: string;
  defaultValue: string;
  invalid: boolean;
  icon: ReactNode;
  maxLength?: number;
  inputMode?: "numeric" | "text";
  hint?: string;
  optional?: boolean;
  uppercase?: boolean;
}) {
  return (
    <label className="flex flex-col gap-2 text-[0.9375rem] font-semibold text-navy">
      <span className="flex items-baseline gap-2">
        {label}
        {optional ? (
          <span className="text-xs font-medium text-muted">Optional</span>
        ) : null}
      </span>
      <span className={fieldShell(invalid)}>
        <span aria-hidden="true" className="pl-4 text-blue">
          <Glyph>{icon}</Glyph>
        </span>
        <input
          name={name}
          autoComplete={autoComplete}
          required={!optional}
          minLength={optional ? undefined : 2}
          maxLength={maxLength}
          inputMode={inputMode}
          placeholder={placeholder}
          defaultValue={defaultValue}
          aria-invalid={invalid}
          aria-describedby={invalid ? "login-error" : undefined}
          className={`${fieldInput} ${uppercase ? "uppercase placeholder:normal-case" : ""}`}
        />
      </span>
      {hint ? <span className="text-xs font-medium text-muted">{hint}</span> : null}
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
        <label
          htmlFor="login-password"
          className="text-[0.9375rem] font-semibold text-navy"
        >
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
          placeholder={
            autoComplete === "new-password" ? "Choose a password" : "Your password"
          }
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
      {left > 0
        ? `Didn’t get it? Send again in 0:${String(left).padStart(2, "0")}`
        : "Send a new code"}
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
          onChange={(event) =>
            setInternational(event.target.value.trim().startsWith("+"))
          }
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

type PaperId = "tradeLicence" | "aadhaar" | "gst";

const PAPERS: { id: PaperId; label: string; note: string; required: boolean }[] = [
  {
    id: "tradeLicence",
    label: "Trade licence",
    note: "The full page, all text readable",
    required: true,
  },
  {
    id: "aadhaar",
    label: "Aadhaar card",
    note: "Front side, the name and photo clear",
    required: true,
  },
  {
    id: "gst",
    label: "GST certificate",
    note: "Only if your shop is GST-registered",
    required: false,
  },
];

/** One paper: a big tap target that opens the camera or files, then shows what was picked. */
function PaperPicker({
  paper,
  file,
  onPick,
}: {
  paper: (typeof PAPERS)[number];
  file: File | undefined;
  onPick: (file: File | undefined) => void;
}) {
  // A local preview of a picked photo, let go when the pick changes.
  const preview = useMemo(
    () => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : ""),
    [file],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-2 text-[0.9375rem] font-semibold text-navy">
        {paper.label}
        {paper.required ? null : (
          <span className="text-xs font-medium text-muted">Optional</span>
        )}
      </span>
      <label
        className={`group flex min-h-[4.5rem] cursor-pointer items-center gap-3 rounded-[14px] border bg-white p-2.5 transition focus-within:ring-4 focus-within:ring-blue/10 ${
          file
            ? "border-ok/40"
            : "border-dashed border-[#bcd0f3] hover:border-blue hover:bg-[#f7faff]"
        }`}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          className="sr-only"
          aria-label={`${paper.label} photo`}
          onChange={(event) => onPick(event.target.files?.[0] ?? undefined)}
        />
        <span
          className={`flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl ${
            file ? "bg-ok-soft text-ok" : "bg-sky text-blue"
          }`}
        >
          {preview ? (
            // A local preview of the picked photo; next/image cannot load blob URLs.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-full object-cover" />
          ) : file ? (
            <Glyph>
              <path d="M7 3h7l5 5v13H7z" />
              <path d="M14 3v5h5" />
            </Glyph>
          ) : (
            <Glyph>
              <path d="M4 8.5h3l1.5-2h7l1.5 2h3v10H4z" />
              <circle cx="12" cy="13.5" r="3" />
            </Glyph>
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold text-navy">
            {file ? file.name : `Add ${paper.label}`}
          </span>
          <span className="text-xs leading-5 text-muted">
            {file
              ? `${Math.max(1, Math.round(file.size / 1024))} KB · Tap to change`
              : paper.note}
          </span>
        </span>
        {file ? (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-ok text-white">
            <Glyph>
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </Glyph>
          </span>
        ) : (
          <span className="shrink-0 rounded-lg bg-sky px-2.5 py-1.5 text-xs font-bold text-blue group-hover:bg-blue group-hover:text-white">
            Choose
          </span>
        )}
      </label>
      {file && !paper.required ? (
        <button
          type="button"
          onClick={() => onPick(undefined)}
          className="self-start text-xs font-semibold text-muted! hover:text-navy! border-0! bg-transparent! p-0! min-h-0!"
        >
          Remove
        </button>
      ) : null}
    </div>
  );
}

type Uploading = { id: PaperId; status: "waiting" | "sending" | "done" };

/** After the phone is confirmed: send each paper, then make the shop and open it. */
function PaperUpload({
  shopName,
  papers,
}: {
  shopName: string;
  papers: Partial<Record<PaperId, File>>;
}) {
  const picked = PAPERS.filter((paper) => papers[paper.id]);
  const [rows, setRows] = useState<Uploading[]>(() =>
    picked.map((paper) => ({ id: paper.id, status: "waiting" })),
  );
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [sent, setSent] = useState<Partial<Record<PaperId, PaperFile>>>({});

  useEffect(() => {
    let stopped = false;
    const mark = (id: PaperId, status: Uploading["status"]) =>
      setRows((now) => now.map((row) => (row.id === id ? { ...row, status } : row)));
    async function run() {
      setError("");
      const done: Partial<Record<PaperId, PaperFile>> = { ...sent };
      try {
        for (const paper of picked) {
          const file = papers[paper.id];
          if (!file || done[paper.id]) continue;
          mark(paper.id, "sending");
          done[paper.id] = await uploadPrivate(file);
          if (stopped) return;
          setSent((now) => ({ ...now, [paper.id]: done[paper.id] }));
          mark(paper.id, "done");
        }
        const { tradeLicence, aadhaar, gst } = done;
        if (!tradeLicence || !aadhaar)
          throw new Error("Add your trade licence and Aadhaar card");
        const made = await openShop({
          shopName,
          tradeLicence,
          aadhaar,
          ...(gst ? { gst } : {}),
        });
        if (!stopped && made?.error) setError(made.error);
      } catch (problem) {
        if (stopped) return;
        setError(
          problem instanceof Error ? problem.message : "The upload did not finish",
        );
        setRows((now) =>
          now.map((row) =>
            row.status === "sending" ? { ...row, status: "waiting" } : row,
          ),
        );
      }
    }
    void run();
    return () => {
      stopped = true;
    };
    // Runs once per try; "Try again" bumps the attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-line rounded-2xl border border-[#dfe7f5]">
        {rows.map((row) => {
          const paper = PAPERS.find((item) => item.id === row.id)!;
          return (
            <li key={row.id} className="flex items-center gap-3 px-4 py-3">
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-full ${
                  row.status === "done" ? "bg-ok text-white" : "bg-sky text-blue"
                }`}
              >
                {row.status === "done" ? (
                  <Glyph>
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </Glyph>
                ) : row.status === "sending" ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-blue border-t-transparent" />
                ) : (
                  <span className="size-2 rounded-full bg-blue/40" />
                )}
              </span>
              <span className="flex-1 text-sm font-semibold text-navy">
                {paper.label}
              </span>
              <span className="text-xs font-semibold text-muted">
                {row.status === "done"
                  ? "Uploaded"
                  : row.status === "sending"
                    ? "Uploading…"
                    : "Waiting"}
              </span>
            </li>
          );
        })}
      </ul>
      {error ? (
        <div className="flex flex-col gap-3">
          <p
            role="alert"
            className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {error}
          </p>
          <button
            type="button"
            onClick={() => setAttempt((count) => count + 1)}
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-blue px-5 font-bold text-white hover:brightness-110"
          >
            Try again
          </button>
        </div>
      ) : (
        <p className="flex items-center justify-center gap-2 text-sm font-semibold text-muted">
          <span className="size-4 animate-spin rounded-full border-2 border-blue border-t-transparent" />
          Opening your shop…
        </p>
      )}
    </div>
  );
}
