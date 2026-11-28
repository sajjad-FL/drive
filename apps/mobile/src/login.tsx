import { useState } from "react";
import { normalizePhone, type SessionUser } from "@drivekhom/shared";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art, ratio } from "@/art";
import { ApiError, isSixDigitCode, requestOtp, verifyOtp, verifyTotp } from "@/auth/api";
import { fill, t } from "@/i18n";
import { Button, colors, ErrorText, Field, radius, shadow } from "@/ui";

type Step = "phone" | "code" | "totp";

export function Login({
  onSignedIn,
  onBack,
}: {
  onSignedIn: (user: SessionUser) => void;
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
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
          Drive<Text style={styles.accent}>Khom</Text>
        </Text>
        <Text style={styles.tagline}>{t("tagline")}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {step === "phone" ? t("loginTitle") : t("enterCode")}
        </Text>
        {step === "phone" ? (
          <>
            <Text style={styles.body}>{t("loginBody")}</Text>
            <Field
              label={t("phone")}
              accessibilityLabel={t("phone")}
              autoComplete="tel"
              inputMode="tel"
              keyboardType="phone-pad"
              placeholder={t("phonePlaceholder")}
              value={phone}
              onChangeText={setPhone}
            />
          </>
        ) : (
          <>
            <Text style={styles.body}>{fill(t("codeSent"), { phone })}</Text>
            <Field
              accessibilityLabel={step === "totp" ? t("authenticatorCode") : t("smsCode")}
              label={step === "totp" ? t("authenticatorCode") : t("smsCode")}
              autoComplete="one-time-code"
              inputMode="numeric"
              keyboardType="number-pad"
              maxLength={6}
              value={code}
              onChangeText={setCode}
              style={styles.codeInput}
            />
          </>
        )}
        <ErrorText text={error} />
        <Button
          label={pending ? t("pleaseWait") : label}
          disabled={pending}
          block
          onPress={() => {
            void submit();
          }}
        />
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

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    gap: 20,
    paddingHorizontal: 20,
    paddingBottom: 32,
    backgroundColor: colors.mist,
  },
  back: { alignSelf: "flex-start", minHeight: 40, justifyContent: "center" },
  backText: { color: colors.blue, fontSize: 16, fontWeight: "700" },
  hero: { alignItems: "center", gap: 8, paddingTop: 24 },
  logoMark: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.navy,
  },
  logoGlyph: { color: colors.white, fontSize: 30, fontWeight: "900" },
  title: {
    color: colors.navy,
    fontSize: 34,
    fontWeight: "900",
    fontStyle: "italic",
    letterSpacing: -0.8,
  },
  accent: { color: colors.blue },
  tagline: { color: colors.muted, fontSize: 16, fontWeight: "600" },
  card: {
    gap: 14,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    padding: 20,
    ...shadow,
  },
  cardTitle: { color: colors.navy, fontSize: 20, fontWeight: "800" },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  codeInput: { fontSize: 24, letterSpacing: 8, textAlign: "center" },
  fine: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
  scene: {
    alignSelf: "center",
    width: "130%",
    aspectRatio: ratio.road,
    marginTop: "auto",
    marginBottom: -32,
  },
});
