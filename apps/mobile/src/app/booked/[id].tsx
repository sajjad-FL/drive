import { useEffect, useState } from "react";
import { formatPaise, kolkataLabel } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { Image, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art, ratio } from "@/art";
import { ApiError } from "@/auth/api";
import { loadTrip, loadVehicle, type Hit, type Trip } from "@/customer/data";
import { fill, t, type MessageKey } from "@/i18n";
import { Button, Card, colors, MoneyRow, Notice, radius } from "@/ui";

/** Shown straight after the booking fee is paid. The title follows the real status. */
function headline(trip: Trip): { title: MessageKey; body: MessageKey; done: boolean } {
  if (trip.status === "CONFIRMED") {
    return { title: "bookingConfirmed", body: "bookedConfirmedBody", done: true };
  }
  if (trip.status === "REQUESTED") {
    return { title: "bookingRequested", body: "bookedRequestedBody", done: true };
  }
  return { title: "paymentProcessing", body: "bookedPendingBody", done: false };
}

export default function BookedScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const insets = useSafeAreaInsets();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [vehicle, setVehicle] = useState<Hit | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void loadTrip(id)
      .then(async (next) => {
        if (cancelled) return;
        setTrip(next);
        const found = await loadVehicle(next.vehicleId).catch(() => null);
        if (!cancelled) setVehicle(found);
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
  }, [id]);

  if (error) return <Notice text={error} />;
  if (!trip || !id) return <Notice text={t("loading")} />;
  const words = headline(trip);
  const name = vehicle ? `${vehicle.brand} ${vehicle.model}` : "";
  const dates = `${kolkataLabel(trip.pickupAt)} – ${kolkataLabel(trip.returnAt)}`;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 40, paddingBottom: insets.bottom },
      ]}
    >
      <View style={[styles.badge, words.done ? null : styles.badgeWait]}>
        <Text style={styles.badgeGlyph}>{words.done ? "✓" : "…"}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>
        {t(words.title)}
      </Text>
      <Text style={styles.body}>
        {fill(t(words.body), { vehicle: name || t("yourVehicle") })}
      </Text>

      <Card style={styles.idCard}>
        <Text style={styles.idLabel}>{t("bookingId")}</Text>
        <Text selectable style={styles.id}>
          {trip.id}
        </Text>
      </Card>

      <Card>
        <MoneyRow label={t("dates")} value={dates} />
        <MoneyRow
          label={t("paidNow")}
          value={formatPaise(trip.price.payNowPaise)}
          strong
        />
        <MoneyRow
          label={t("payPickup")}
          value={formatPaise(trip.price.payAtPickupPaise)}
        />
      </Card>

      <View style={styles.buttons}>
        <Button
          label={t("viewBooking")}
          block
          onPress={() =>
            router.replace({ pathname: "/bookings/[id]", params: { id } } as Href)
          }
        />
        <Button
          label={t("shareReceipt")}
          tone="outline"
          block
          onPress={() => {
            void Share.share({
              message: [
                `${t("appName")} · ${t(words.title)}`,
                `${t("bookingId")}: ${trip.id}`,
                name,
                dates,
                `${t("paidNow")}: ${formatPaise(trip.price.payNowPaise)}`,
                `${t("payPickup")}: ${formatPaise(trip.price.payAtPickupPaise)}`,
              ]
                .filter(Boolean)
                .join("\n"),
            });
          }}
        />
        <Button
          label={t("backHome")}
          tone="soft"
          block
          onPress={() => {
            if (router.canDismiss()) router.dismissAll();
          }}
        />
      </View>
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
  page: {
    flexGrow: 1,
    alignItems: "stretch",
    gap: 16,
    paddingHorizontal: 20,
    backgroundColor: colors.white,
  },
  badge: {
    alignSelf: "center",
    width: 96,
    height: 96,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 48,
    backgroundColor: colors.ok,
    borderWidth: 8,
    borderColor: colors.okSoft,
  },
  badgeWait: { backgroundColor: colors.blue, borderColor: colors.blueSoft },
  badgeGlyph: { color: colors.white, fontSize: 44, fontWeight: "900" },
  title: {
    color: colors.navy,
    fontSize: 26,
    fontWeight: "900",
    textAlign: "center",
  },
  body: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    marginTop: -6,
  },
  idCard: {
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.mist,
    borderColor: colors.mist,
    shadowOpacity: 0,
    elevation: 0,
  },
  idLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  id: { color: colors.navy, fontSize: 16, fontWeight: "900", letterSpacing: 0.5 },
  buttons: { gap: 10, marginTop: 4, borderRadius: radius.lg },
  scene: {
    alignSelf: "center",
    width: "120%",
    aspectRatio: ratio.road,
    marginTop: "auto",
  },
});
