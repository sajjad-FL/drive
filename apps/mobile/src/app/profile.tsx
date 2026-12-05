import { useEffect, useState } from "react";
import { type Href, router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { SessionUser } from "@drivekhom/shared";
import { signOut } from "@/auth/api";
import { getSessionUser, onSessionChange } from "@/auth/session";
import { AppHeader } from "@/home";
import { t } from "@/i18n";
import { PushPrompt } from "@/push";
import { askSignIn, TabShell } from "@/tab-bar";
import { Button, Card, colors, ListRow, type } from "@/ui";

export default function ProfileScreen() {
  const [user, setUser] = useState<SessionUser | null>(getSessionUser);
  useEffect(() => onSessionChange(setUser), []);

  return (
    <TabShell active="profile">
      <AppHeader
        subtitle={t("tabProfile")}
        showBell={Boolean(user)}
        user={user}
        onSignIn={askSignIn}
        onSignedOut={() => {
          if (router.canDismiss()) router.dismissAll();
        }}
        onOpenNotifications={() => router.push("/notifications" as Href)}
      />
      <ScrollView contentContainerStyle={styles.page}>
        {user ? (
          <Card style={styles.me}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user.name || user.phone || "?").slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View style={styles.meText}>
              <Text style={type.h3}>{user.name || t("rider")}</Text>
              {user.phone ? <Text style={type.muted}>{user.phone}</Text> : null}
            </View>
          </Card>
        ) : (
          <Card style={styles.signIn}>
            <Text style={type.h2}>{t("signInTitle")}</Text>
            <Text style={type.muted}>{t("signInBody")}</Text>
            <Button label={t("signIn")} block onPress={askSignIn} />
          </Card>
        )}

        {user ? <PushPrompt /> : null}

        <Card>
          {user ? (
            <ListRow
              glyph="▣"
              title={t("licenceTitle")}
              subtitle={t("licenceRow")}
              onPress={() => router.push("/licence" as Href)}
            />
          ) : null}
          <ListRow
            glyph="⌖"
            title={t("map")}
            subtitle={t("mapRow")}
            onPress={() => router.push("/map" as Href)}
          />
          <ListRow
            glyph="!"
            tone="danger"
            title={t("sosLink")}
            subtitle={t("sosRow")}
            onPress={() => router.push("/sos" as Href)}
          />
        </Card>

        {user ? (
          <>
            <Card>
              <ListRow
                glyph="×"
                title={t("deleteAccount")}
                onPress={() => router.push("/delete-account" as Href)}
              />
            </Card>
            <Button
              label={t("signOut")}
              tone="outline"
              block
              onPress={() => {
                void signOut().then(() => {
                  if (router.canDismiss()) router.dismissAll();
                });
              }}
            />
          </>
        ) : null}
      </ScrollView>
    </TabShell>
  );
}

const styles = StyleSheet.create({
  // The floating tab bar sits over the last 84 px.
  page: { flexGrow: 1, gap: 14, padding: 16, paddingBottom: 128 },
  me: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: {
    width: 54,
    height: 54,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 27,
    backgroundColor: colors.navy,
  },
  avatarText: { color: colors.white, fontSize: 22, fontWeight: "900" },
  meText: { flex: 1, gap: 2 },
  signIn: { backgroundColor: colors.blueSoft, borderColor: colors.blueLine },
});
