import { useEffect, useState, type ReactNode } from "react";
import { normalizePhone, PASSWORD_MIN, type SessionUser } from "@drivekhom/shared";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art, ratio } from "@/art";
import {
  ApiError,
  isSixDigitCode,
  requestOtp,
  resetPassword,
  signInWithPassword,
  signUp,
  startSignUp,
  verifyTotp,
} from "@/auth/api";
import { fill, t } from "@/i18n";
import { colors, shadow } from "@/ui";

type Mode = "signin" | "signup" | "forgot";
/** form: the first screen. verify: the code that proves a new account's phone. */
type Step = "form" | "verify" | "reset" | "totp";

const RESEND_SECONDS = 60;

/** Sign in and sign up, the same steps and words as the website's login page. */
export function Login({
  onSignedIn,
  onBack,
}: {
  onSignedIn: (user: SessionUser) => void;
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>("signin");
  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [sends, setSends] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setStep("form");
    setCode("");
    setPassword("");
    setError("");
  }

  async function run(work: () => Promise<void>) {
    setError("");
    setPending(true);
    try {
      await work();
    } catch (caught) {
      setError(caught instanceof ApiError && !caught.offline ? caught.message : t("offline"));
    } finally {
      setPending(false);
    }
  }

  async function finish(result: Awaited<ReturnType<typeof signInWithPassword>>) {
    if (result.kind === "mfa") {
      setMfaToken(result.mfaToken);
      setCode("");
      setStep("totp");
      return;
    }
    setPassword("");
    onSignedIn(result.user);
  }

  function submit() {
    void run(async () => {
      if (step === "totp") {
        if (!isSixDigitCode(code)) return setError(t("enterCode"));
        onSignedIn(await verifyTotp(mfaToken, code));
        return;
      }
      if (step === "verify") {
        if (!isSixDigitCode(code)) return setError(t("enterCode"));
        await finish(await signUp({ name: name.trim(), phone, password, code }));
        return;
      }
      if (step === "reset") {
        if (!isSixDigitCode(code)) return setError(t("enterCode"));
        if (password.length < PASSWORD_MIN) return setError(t("shortPassword"));
        await finish(await resetPassword(phone, code, password));
        return;
      }
      const normalised = normalizePhone(phone);
      if (!normalised) return setError(t("enterPhone"));
      if (mode === "signup") {
        if (name.trim().length < 2) return setError(t("enterName"));
        if (password.length < PASSWORD_MIN) return setError(t("shortPassword"));
        // The account is made only after the phone proves it is theirs.
        await startSignUp(normalised);
        setPhone(normalised);
        setCode("");
        setSends((count) => count + 1);
        setStep("verify");
        return;
      }
      if (mode === "forgot") {
        await requestOtp(normalised);
        setPhone(normalised);
        setCode("");
        setPassword("");
        setSends((count) => count + 1);
        setStep("reset");
        return;
      }
      if (!password) return setError(t("enterPassword"));
      await finish(await signInWithPassword(normalised, password));
    });
  }

  function resend() {
    void run(async () => {
      if (step === "verify") await startSignUp(phone);
      else await requestOtp(phone);
      setSends((count) => count + 1);
    });
  }

  const title =
    step === "totp"
      ? t("totpTitle")
      : step === "reset"
        ? t("resetTitle")
        : step === "verify"
          ? t("verifyTitle")
          : mode === "signup"
            ? t("signUpTitle")
            : mode === "forgot"
              ? t("forgotTitle")
              : t("signInTitle2");
  const text =
    step === "totp"
      ? t("totpText")
      : step === "reset"
        ? fill(t("codeSent"), { phone })
        : step === "verify"
          ? fill(t("verifyText"), { name: name.trim().split(" ")[0] ?? "", phone })
          : mode === "signup"
            ? t("signUpText")
            : mode === "forgot"
              ? t("forgotText")
              : t("signInText");
  const label =
    step === "totp"
      ? t("confirm")
      : step === "reset"
        ? t("saveSignIn")
        : step === "verify"
          ? t("verifyCreate")
          : mode === "signup"
            ? t("continue")
            : mode === "forgot"
              ? t("sendCode")
              : t("signIn");
  const onForm = step === "form";
  const invalid = Boolean(error);

  return (
    <ScrollView
      contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12 }]}
      keyboardShouldPersistTaps="handled"
    >
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("back")}
          onPress={onBack}
          hitSlop={12}
          style={styles.back}
        >
          <Text style={styles.backText}>‹ {t("back")}</Text>
        </Pressable>
      ) : null}
      <View style={styles.hero}>
        <View style={styles.logoMark}>
          <Text style={styles.logoGlyph}>◢</Text>
        </View>
        <Text style={styles.title}>
          Dwi<Text style={styles.accent}>jo</Text>
        </Text>
        <Text style={styles.tagline}>{t("tagline")}</Text>
      </View>

      <View style={styles.card}>
        {onForm && mode !== "forgot" ? (
          <View style={styles.modes} accessibilityRole="tablist">
            <ModeTab on={mode === "signin"} onPress={() => switchMode("signin")}>
              {t("modeSignIn")}
            </ModeTab>
            <ModeTab on={mode === "signup"} onPress={() => switchMode("signup")}>
              {t("modeSignUp")}
            </ModeTab>
          </View>
        ) : null}

        <View style={styles.heading}>
          {mode === "signup" && (onForm || step === "verify") ? (
            <View style={styles.stepRow}>
              <View style={[styles.stepBar, styles.stepOn]} />
              <View style={[styles.stepBar, step === "verify" ? styles.stepOn : null]} />
              <Text style={styles.stepText}>
                {fill(t("stepOf"), { step: step === "verify" ? "2" : "1" }).toUpperCase()}
              </Text>
            </View>
          ) : null}
          <Text accessibilityRole="header" style={styles.cardTitle}>
            {title}
          </Text>
          <Text style={styles.body}>{text}</Text>
        </View>

        {onForm ? (
          <>
            {mode === "signup" ? (
              <Input
                label={t("fullName")}
                glyph="☺"
                value={name}
                onChangeText={setName}
                placeholder={t("fullNamePlaceholder")}
                autoComplete="name"
                invalid={invalid}
              />
            ) : null}
            <Input
              label={t("phone")}
              glyph="☏"
              prefix={phone.trim().startsWith("+") ? undefined : "+91"}
              value={phone}
              onChangeText={setPhone}
              placeholder="98765 43210"
              autoComplete="tel"
              keyboardType="phone-pad"
              returnKeyType="next"
              invalid={invalid}
            />
            {mode !== "forgot" ? (
              <PasswordInput
                label={t("password")}
                value={password}
                onChangeText={setPassword}
                isNew={mode === "signup"}
                onSubmit={submit}
                invalid={invalid}
                aside={
                  mode === "signin" ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => switchMode("forgot")}
                      hitSlop={8}
                    >
                      <Text style={styles.link}>{t("forgotPassword")}</Text>
                    </Pressable>
                  ) : null
                }
              />
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.fieldBlock}>
              <Text style={styles.label}>
                {step === "totp" ? t("authenticatorCode") : t("smsCode")}
              </Text>
              <TextInput
                accessibilityLabel={step === "totp" ? t("authenticatorCode") : t("smsCode")}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                inputMode="numeric"
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
                value={code}
                onChangeText={setCode}
                onSubmitEditing={step === "reset" ? undefined : submit}
                returnKeyType="go"
                placeholder="••••••"
                placeholderTextColor="rgba(100,116,139,0.35)"
                style={[styles.codeInput, invalid ? styles.invalid : null]}
              />
            </View>
            {step === "reset" ? (
              <PasswordInput
                label={t("newPassword")}
                value={password}
                onChangeText={setPassword}
                isNew
                onSubmit={submit}
                invalid={invalid}
              />
            ) : null}
          </>
        )}

        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: pending, busy: pending }}
          disabled={pending}
          onPress={submit}
          style={({ pressed }) => [
            styles.submit,
            pending ? styles.disabled : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <Text style={styles.submitText}>{pending ? t("pleaseWait") : `${label}  →`}</Text>
        </Pressable>

        {step === "verify" || step === "reset" ? (
          <View style={styles.after}>
            <ResendButton key={sends} disabled={pending} onPress={resend} />
            <TextButton
              muted
              onPress={() => {
                setStep("form");
                setCode("");
                setError("");
                if (step === "verify") setPassword("");
              }}
            >
              {step === "verify" ? t("editDetails") : t("differentNumber")}
            </TextButton>
          </View>
        ) : step === "totp" ? (
          <TextButton onPress={() => switchMode(mode)}>{t("backToSignIn")}</TextButton>
        ) : mode === "forgot" ? (
          <TextButton onPress={() => switchMode("signin")}>{t("backToSignIn")}</TextButton>
        ) : (
          <Text style={styles.partner}>{t("partnerNote")}</Text>
        )}
      </View>
      <Text style={styles.fine}>{t("loginFine")}</Text>
      <Image
        source={art.roadScene}
        style={styles.scene}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </ScrollView>
  );
}

function ModeTab({ on, onPress, children }: { on: boolean; onPress: () => void; children: string }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={[styles.mode, on ? styles.modeOn : null]}
    >
      <Text style={[styles.modeText, on ? styles.modeTextOn : null]}>{children}</Text>
    </Pressable>
  );
}

function Input({
  label,
  glyph,
  prefix,
  invalid,
  aside,
  right,
  ...props
}: React.ComponentProps<typeof TextInput> & {
  label: string;
  glyph: string;
  prefix?: string;
  invalid: boolean;
  aside?: ReactNode;
  right?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldBlock}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {aside}
      </View>
      <View
        style={[
          styles.shell,
          focused ? styles.shellFocus : null,
          invalid ? styles.invalid : null,
        ]}
      >
        <Text style={styles.glyph} accessibilityElementsHidden>
          {glyph}
        </Text>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="rgba(100,116,139,0.6)"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
          style={styles.input}
        />
        {right}
      </View>
    </View>
  );
}

function PasswordInput({
  label,
  value,
  onChangeText,
  isNew,
  onSubmit,
  invalid,
  aside,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  isNew: boolean;
  /** The keyboard's Go key sends the form. */
  onSubmit: () => void;
  invalid: boolean;
  aside?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.fieldBlock}>
      <Input
        label={label}
        glyph="🔒"
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!shown}
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={isNew ? "new-password" : "current-password"}
        textContentType={isNew ? "newPassword" : "password"}
        placeholder={isNew ? t("choosePassword") : t("passwordPlaceholder")}
        invalid={invalid}
        aside={aside}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? t("hidePassword") : t("showPassword")}
            accessibilityState={{ selected: shown }}
            onPress={() => setShown((now) => !now)}
            hitSlop={8}
            style={styles.eye}
          >
            <Text style={styles.eyeText}>{shown ? "◡" : "◉"}</Text>
          </Pressable>
        }
      />
      {isNew ? <Text style={styles.hint}>{t("passwordHint")}</Text> : null}
    </View>
  );
}

/** Sends a new code, after a short wait so the SMS limit isn't hit by accident. */
function ResendButton({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const [left, setLeft] = useState(RESEND_SECONDS);
  useEffect(() => {
    const timer = setInterval(() => {
      setLeft((value) => {
        if (value <= 1) clearInterval(timer);
        return Math.max(0, value - 1);
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const waiting = left > 0;
  return (
    <TextButton muted={waiting} disabled={disabled || waiting} onPress={onPress}>
      {waiting
        ? fill(t("resendIn"), { seconds: String(left).padStart(2, "0") })
        : t("resendNow")}
    </TextButton>
  );
}

function TextButton({
  children,
  onPress,
  disabled = false,
  muted = false,
}: {
  children: string;
  onPress: () => void;
  disabled?: boolean;
  muted?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={styles.textButton}
    >
      <Text style={[styles.link, muted ? styles.linkMuted : null]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    // The road picture is wider than the screen; don't let the page scroll sideways.
    overflow: "hidden",
    gap: 20,
    paddingHorizontal: 16,
    paddingBottom: 32,
    backgroundColor: colors.mist,
  },
  back: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center" },
  backText: { color: colors.blue, fontSize: 16, fontWeight: "700" },
  hero: { alignItems: "center", gap: 6, paddingTop: 8 },
  logoMark: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: colors.blue,
  },
  logoGlyph: { color: colors.white, fontSize: 26, fontWeight: "900" },
  title: {
    color: colors.navy,
    fontSize: 30,
    fontWeight: "900",
    fontStyle: "italic",
    letterSpacing: -0.8,
  },
  accent: { color: colors.blue },
  tagline: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  card: {
    gap: 16,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#dfe7f5",
    backgroundColor: colors.white,
    padding: 20,
    ...shadow,
  },
  modes: {
    flexDirection: "row",
    gap: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#dfe7f5",
    backgroundColor: colors.mist,
    padding: 4,
  },
  mode: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  modeOn: {
    backgroundColor: colors.white,
    shadowColor: "#09265b",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  modeText: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  modeTextOn: { color: colors.blue },
  heading: { gap: 8 },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  stepBar: { width: 24, height: 6, borderRadius: 3, backgroundColor: colors.blueLine },
  stepOn: { backgroundColor: colors.blue },
  stepText: { marginLeft: 6, color: colors.blue, fontSize: 12, fontWeight: "800" },
  cardTitle: { color: colors.navy, fontSize: 28, fontWeight: "900", letterSpacing: -0.4 },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  fieldBlock: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { color: colors.navy, fontSize: 15, fontWeight: "600" },
  shell: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#dfe7f5",
    backgroundColor: colors.white,
    paddingLeft: 16,
  },
  shellFocus: { borderColor: colors.blue },
  invalid: { borderColor: "#fca5a5" },
  glyph: { color: colors.blue, fontSize: 16, width: 20, textAlign: "center" },
  prefix: {
    marginLeft: 8,
    paddingRight: 12,
    borderRightWidth: 1,
    borderRightColor: "#dfe7f5",
    color: colors.navy,
    fontSize: 17,
    fontWeight: "600",
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: 12,
    color: colors.navy,
    fontSize: 17,
    fontWeight: "600",
  },
  eye: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: 6 },
  eyeText: { color: colors.muted, fontSize: 18 },
  hint: { color: colors.muted, fontSize: 13 },
  codeInput: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#dfe7f5",
    backgroundColor: colors.white,
    color: colors.navy,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: 8,
    textAlign: "center",
  },
  error: {
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: "#fef2f2",
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "600",
  },
  submit: {
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.blue,
    shadowColor: colors.blue,
    shadowOpacity: 0.45,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  submitText: { color: colors.white, fontSize: 17, fontWeight: "700" },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.88 },
  after: { alignItems: "center", gap: 2 },
  textButton: { minHeight: 44, alignSelf: "center", justifyContent: "center", paddingHorizontal: 12 },
  link: { color: colors.blue, fontSize: 14, fontWeight: "600" },
  linkMuted: { color: colors.muted },
  partner: {
    borderTopWidth: 1,
    borderTopColor: "#dfe7f5",
    paddingTop: 16,
    color: colors.muted,
    fontSize: 13,
    textAlign: "center",
  },
  fine: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
  scene: {
    alignSelf: "center",
    width: "130%",
    aspectRatio: ratio.road,
    marginTop: "auto",
    marginBottom: -32,
  },
});
