import { useEffect, useState } from "react";
import { formatPaise, kolkataLabel } from "@drivekhom/shared";
import { type Href, router } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { art, ratio } from "@/art";
import { ApiError } from "@/auth/api";
import { getSessionUser } from "@/auth/session";
import { loadTrips, statusText, statusTone } from "@/customer/data";
import { AppHeader } from "@/home";
import { t } from "@/i18n";
import { askSignIn, TabShell } from "@/tab-bar";
import { Button, Card, colors, Pill, radius, shadow, type } from "@/ui";

type Row = Awaited<ReturnType<typeof loadTrips>>[number];

export default function BookingsScreen() {
  const user = getSessionUser();
  const signedIn = Boolean(user);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void loadTrips()
      .then((next) => {
        if (!cancelled) setRows(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof ApiError && !caught.offline ? caught.message : t("offline"),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  return (
    <TabShell active="bookings">
      <AppHeader
        subtitle={signedIn ? t("myBookings") : undefined}
        showBell={signedIn}
        user={user}
        onSignIn={askSignIn}
        onOpenNotifications={() => router.push("/notifications" as Href)}
      />
      <ScrollView contentContainerStyle={styles.page}>
        {!signedIn ? (
          <Empty
            title={t("signInTitle")}
            body={t("bookingsSignIn")}
            action={t("signIn")}
            onAction={askSignIn}
          />
        ) : error ? (
          <Empty title={t("somethingWrong")} body={error} />
        ) : !rows ? (
          <Text style={type.muted}>{t("loading")}</Text>
        ) : rows.length === 0 ? (
          <Empty
            title={t("emptyBookings")}
            body={t("emptyBookingsBody")}
            action={t("findVehicles")}
            onAction={() => {
              if (router.canDismiss()) router.dismissAll();
            }}
          />
        ) : (
          rows.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="link"
              onPress={() =>
                router.push({
                  pathname: "/bookings/[id]",
                  params: { id: row.id },
                } as Href)
              }
              style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
            >
              <View style={styles.cardTop}>
                <Pill label={statusText(row.status)} tone={statusTone(row.status)} />
                <Text style={styles.chevron}>›</Text>
              </View>
              <Text style={styles.when}>{kolkataLabel(row.pickupAt)}</Text>
              <Text style={type.muted}>
                {t("until")} {kolkataLabel(row.returnAt)}
              </Text>
              <View style={styles.cardFoot}>
                <Text style={styles.idText} numberOfLines={1}>
                  #{row.id.slice(-8).toUpperCase()}
                </Text>
                <Text style={styles.fee}>{formatPaise(row.payNowPaise)}</Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </TabShell>
  );
}

function Empty({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={styles.empty}>
      <Image
        source={art.featureBook}
        style={styles.emptyArt}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text style={[type.h2, styles.center]}>{title}</Text>
      <Text style={[type.muted, styles.center]}>{body}</Text>
      {action && onAction ? <Button label={action} block onPress={onAction} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, gap: 12, padding: 16, paddingBottom: 32 },
  card: {
    gap: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 16,
    ...shadow,
  },
  pressed: { opacity: 0.85 },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300" },
  when: { color: colors.navy, fontSize: 17, fontWeight: "800", marginTop: 4 },
  cardFoot: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  idText: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  fee: { color: colors.navy, fontSize: 14, fontWeight: "800" },
  empty: { alignItems: "stretch", gap: 10, paddingVertical: 28 },
  emptyArt: { alignSelf: "center", width: 120, height: 120 / ratio.feature },
  center: { textAlign: "center" },
});
