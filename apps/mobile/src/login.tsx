import { useState } from "react";
import { normalizePhone, type SessionUser } from "@drivekhom/shared";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError, isSixDigitCode, requestOtp, verifyOtp, verifyTotp } from "@/auth/api";
import { fill, t } from "@/i18n";
import { Button, colors } from "@/ui";

type Step = "phone" | "code" | "totp";

export function Login({ onSignedIn }: { onSignedIn: (user: SessionUser) => void }) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
    setError("");
    const normalised = normalizePhone(phone);
    if (!normalised) {
      setError(t("enterPhone"));
      return;
    }
    if (step !== "phone" && !isSixDigitCode(code)) {
      setError(t("enterCode"));
      return;
    }
    setPending(true);
    try {
      if (step === "phone") {
        await requestOtp(normalised);
        setPhone(normalised);
        setStep("code");
        return;
      }
      if (step === "code") {
        const result = await verifyOtp(normalised, code);
        if (result.kind === "mfa") {
          setMfaToken(result.mfaToken);
          setCode("");
          setStep("totp");
          return;
        }
        onSignedIn(result.user);
        return;
      }
      onSignedIn(await verifyTotp(mfaToken, code));
    } catch (caught) {
      setError(
        caught instanceof ApiError && !caught.offline ? caught.message : t("offline"),
      );
    } finally {
      setPending(false);
    }
  }

  const label =
    step === "phone" ? t("sendCode") : step === "totp" ? t("confirm") : t("signIn");

  return (
    <View style={styles.screen}>
      <Text style={styles.kicker}>{t("town")}</Text>
      <Text style={styles.title}>{t("appName")}</Text>
      <Text style={styles.tagline}>{t("tagline")}</Text>
      {step === "phone" ? (
        <TextInput
          accessibilityLabel={t("phone")}
          autoComplete="tel"
          inputMode="tel"
          keyboardType="phone-pad"
          placeholder={t("phonePlaceholder")}
          placeholderTextColor={colors.muted}
          value={phone}
          onChangeText={setPhone}
          style={styles.input}
        />
      ) : (
        <>
          <Text style={styles.body}>{fill(t("codeSent"), { phone })}</Text>
          <TextInput
            accessibilityLabel={step === "totp" ? t("authenticatorCode") : t("smsCode")}
            autoComplete="one-time-code"
            inputMode="numeric"
            keyboardType="number-pad"
            maxLength={6}
            value={code}
            onChangeText={setCode}
            style={styles.input}
          />
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <Button
        label={pending ? t("pleaseWait") : label}
        disabled={pending}
        onPress={() => {
          void submit();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 32,
    backgroundColor: colors.canvas,
  },
  kicker: {
    color: colors.blue,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.navy,
    fontSize: 40,
    fontWeight: "700",
  },
  tagline: {
    color: colors.navy,
    fontSize: 20,
  },
  body: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 26,
  },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
  error: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: "700",
  },
});
