import { useEffect, useState } from "react";
import { type Href, router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { getSessionUser } from "@/auth/session";
import {
  loadNotifications,
  markNotificationsRead,
  type MobileNotification,
} from "@/customer/data";
import { AppHeader } from "@/home";
import { t } from "@/i18n";
import { askSignIn } from "@/tab-bar";
import { Button, Card, colors, radius, shadow, type } from "@/ui";

export default function NotificationsScreen() {
  const signedIn = Boolean(getSessionUser());
  const [rows, setRows] = useState<MobileNotification[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void loadNotifications()
      .then(async (next) => {
        if (cancelled) return;
        setRows(next);
        const unread = next.filter((row) => !row.read).map((row) => row.id);
        if (unread.length > 0) {
          await markNotificationsRead(unread);
          if (!cancelled) {
            setRows((current) =>
              current ? current.map((row) => ({ ...row, read: true })) : current,
            );
          }
        }
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof ApiError && !caught.offline ? caught.message : t("offline"));
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  if (!signedIn) {
    return (
      <View style={styles.page}>
        <AppHeader subtitle={t("notificationsTitle")} />
        <View style={styles.pad}>
          <Card>
            <Text style={type.muted}>{t("bookingsSignIn")}</Text>
            <Button label={t("signIn")} block onPress={askSignIn} />
          </Card>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <AppHeader subtitle={t("notificationsTitle")} showBell user={getSessionUser()} />
      <ScrollView contentContainerStyle={styles.pad}>
        {error ? (
          <Card>
            <Text style={type.muted}>{error}</Text>
          </Card>
        ) : rows === null ? (
          <Text style={type.muted}>{t("loading")}</Text>
        ) : rows.length === 0 ? (
          <Card>
            <Text style={type.muted}>{t("noUpdatesYet")}</Text>
          </Card>
        ) : (
          rows.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole={row.href ? "link" : "text"}
              onPress={() => {
                const href = mobileHrefFromUpdate(row.href);
                if (href) router.push(href);
              }}
              style={({ pressed }) => [styles.item, pressed ? styles.pressed : null]}
            >
              <View style={styles.itemTop}>
                <Text style={styles.itemTitle}>{row.title}</Text>
                {!row.read ? <View style={styles.unreadDot} /> : null}
              </View>
              <Text style={styles.itemBody}>{row.body}</Text>
              {row.href ? <Text style={styles.open}>Open</Text> : null}
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function mobileHrefFromUpdate(path: string): Href | null {
  if (!path || !path.startsWith("/")) return null;
  if (path.startsWith("/bookings/")) {
    const id = path.slice("/bookings/".length).split("/")[0];
    if (!id) return null;
    return { pathname: "/bookings/[id]", params: { id } } as Href;
  }
  if (path.startsWith("/account/bookings/")) {
    const id = path.slice("/account/bookings/".length).split("/")[0];
    if (!id) return null;
    return { pathname: "/bookings/[id]", params: { id } } as Href;
  }
  if (path === "/account" || path.startsWith("/account/")) return "/bookings" as Href;
  if (path === "/partner" || path.startsWith("/partner/")) return "/" as Href;
  if (path === "/admin" || path.startsWith("/admin/")) return "/" as Href;
  return null;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.mist },
  pad: { flexGrow: 1, gap: 12, padding: 16, paddingBottom: 32 },
  item: {
    gap: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
    ...shadow,
  },
  pressed: { opacity: 0.85 },
  itemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  itemTitle: { color: colors.navy, fontSize: 15, fontWeight: "800", flex: 1, paddingRight: 8 },
  itemBody: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.blue },
  open: { color: colors.blue, fontSize: 13, fontWeight: "700", marginTop: 2 },
});
