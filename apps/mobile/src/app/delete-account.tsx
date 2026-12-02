import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { ApiError, apiJson, signOut } from "@/auth/api";
import { t } from "@/i18n";
import { Button, Card, colors, ErrorText, Field, Screen, type } from "@/ui";

const PHRASE = "delete my account";

export default function DeleteAccountScreen() {
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <Screen>
      <Card style={styles.warn}>
        <Text style={[type.h2, styles.danger]}>{t("deleteAccount")}</Text>
        <Text style={type.body}>{t("deleteAccountBody")}</Text>
      </Card>
      <Card>
        <Field
          label={t("deletePhrase")}
          accessibilityLabel={t("deletePhrase")}
          value={confirm}
          onChangeText={setConfirm}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={PHRASE}
        />
        <ErrorText text={error} />
        {done ? <Text style={type.body}>{t("accountDeleted")}</Text> : null}
        <Button
          label={pending ? t("pleaseWait") : t("deleteAccount")}
          tone="danger"
          block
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
                if (router.canDismiss()) router.dismissAll();
                else router.replace("/");
              })
              .catch((caught: unknown) => {
                setError(
                  caught instanceof ApiError ? caught.message : t("somethingWrong"),
                );
                setPending(false);
              });
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  warn: { borderColor: colors.dangerSoft, backgroundColor: "#fff7f7" },
  danger: { color: colors.danger },
});
