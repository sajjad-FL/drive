import { useState } from "react";
import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { ApiError, apiJson, signOut } from "@/auth/api";
import { t } from "@/i18n";
import { Button, colors } from "@/ui";

const PHRASE = "delete my account";

export default function DeleteAccountScreen() {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>{t("deleteAccount")}</Text>
      <Text style={styles.body}>{t("deleteAccountBody")}</Text>
      <Text style={styles.label}>{t("deletePhrase")}</Text>
      <TextInput
        accessibilityLabel={t("deletePhrase")}
        value={confirm}
        onChangeText={setConfirm}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {done ? <Text style={styles.body}>{t("accountDeleted")}</Text> : null}
      <Button
        label={pending ? t("pleaseWait") : t("deleteAccount")}
        tone="danger"
        disabled={pending || done || confirm !== PHRASE}
        onPress={() => {
          setPending(true);
          setError("");
          void apiJson("/account/deletion", {
            method: "POST",
            auth: true,
            body: { confirm },
          })
            .then(() => signOut())
            .then(() => {
              setDone(true);
              setPending(false);
              router.replace("/");
            })
            .catch((caught: unknown) => {
              setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
              setPending(false);
            });
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.canvas },
  title: { color: colors.navy, fontSize: 32, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 16, lineHeight: 24 },
  label: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
  error: { color: colors.danger, fontSize: 16, fontWeight: "700" },
});
