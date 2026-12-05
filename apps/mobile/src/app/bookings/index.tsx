import { useEffect, useState } from "react";
import { formatPaise, type BookingStatus } from "@drivekhom/shared";
import { type Href, router } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { art, ratio } from "@/art";
import { ApiError } from "@/auth/api";
import { getSessionUser } from "@/auth/session";
import { loadTrips, loadVehicle, statusText, type Hit } from "@/customer/data";
import { openDirections } from "@/customer/device";
import { TripBackdrop } from "@/customer/trip-backdrop";
import {
  longDay,
  returnClock,
  shortDay,
  startsIn,
  timeOfDay,
  tripLength,
  tripProgress,
} from "@/customer/trip-time";
import { AppHeader } from "@/home";
import { fill, t } from "@/i18n";
import { askSignIn, TAB_BAR_SPACE, TabShell } from "@/tab-bar";
import { Button, Card, colors, radius, shadow, type } from "@/ui";

type Row = Awaited<ReturnType<typeof loadTrips>>[number];

const ENDED: readonly BookingStatus[] = [
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "REJECTED",
  "NO_SHOW",
];

/** Your trips: the one on now first, then what is coming, then the past. */
export default function BookingsScreen() {
  const user = getSessionUser();
  const signedIn = Boolean(user);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [vehicles, setVehicles] = useState<Record<string, Hit>>({});
  const [error, setError] = useState("");
  // The clock, read once when the list loads, so every row agrees.
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void loadTrips()
      .then(async (next) => {
        if (cancelled) return;
        setNow(Date.now());
        setRows(next);
        const ids = [...new Set(next.map((row) => row.vehicleId))];
        const found = await Promise.all(ids.map((id) => loadVehicle(id).catch(() => null)));
        if (cancelled) return;
        setVehicles(
          Object.fromEntries(found.flatMap((hit) => (hit ? [[hit.id, hit] as const] : []))),
        );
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

  const live = rows?.find((row) => row.status === "ON_TRIP" || row.status === "INCIDENT");
  const coming = (rows ?? [])
    .filter((row) => row !== live && !ENDED.includes(row.status))
    .sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt));
  const past = (rows ?? []).filter((row) => ENDED.includes(row.status));

  return (
    <TabShell active="bookings">
      <AppHeader
        subtitle={signedIn ? t("yourTrips") : undefined}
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
            onAction={goHome}
          />
        ) : (
          <>
            <View style={styles.titleRow}>
              <Text accessibilityRole="header" style={styles.title}>
                {t("yourTrips")}
              </Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t("bookVehicle")}
                onPress={goHome}
                style={({ pressed }) => [styles.plus, pressed ? styles.pressed : null]}
              >
                <Text style={styles.plusText}>+</Text>
              </Pressable>
            </View>
            {live ? <LiveTrip row={live} vehicle={vehicles[live.vehicleId]} now={now} /> : null}
            {coming.length > 0 ? (
              <>
                <Text style={styles.group}>{t("upcoming")}</Text>
                {coming.map((row) => (
                  <TripRow key={row.id} row={row} vehicle={vehicles[row.vehicleId]} now={now} />
                ))}
              </>
            ) : null}
            {past.length > 0 ? (
              <>
                <Text style={styles.group}>{t("pastTrips")}</Text>
                {past.map((row) => (
                  <TripRow key={row.id} row={row} vehicle={vehicles[row.vehicleId]} now={now} past />
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </TabShell>
  );
}

function goHome() {
  if (router.canDismiss()) router.dismissAll();
  else router.replace("/" as Href);
}

function openTrip(id: string) {
  router.push({ pathname: "/bookings/[id]", params: { id } } as Href);
}

function vehicleName(vehicle: Hit | undefined): string {
  return vehicle ? `${vehicle.brand} ${vehicle.model}` : t("yourVehicle");
}

function Photo({ vehicle, size }: { vehicle: Hit | undefined; size: number }) {
  const source = vehicle?.photoUrl
    ? { uri: vehicle.photoUrl }
    : vehicle?.type === "car"
      ? art.carBlue
      : vehicle?.type === "bike"
        ? art.bikeClassic
        : art.scooterBlue;
  return (
    <View style={[styles.photoBox, { width: size, height: size }]}>
      <Image
        source={source}
        style={styles.photo}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** The trip on now: time left to return, how far through it is, and the quick actions. */
function LiveTrip({ row, vehicle, now }: { row: Row; vehicle: Hit | undefined; now: number }) {
  const left = returnClock(row.returnAt, now);
  const progress = tripProgress(row, now);
  return (
    <View style={[styles.live, left.late ? styles.liveLate : null]}>
      <TripBackdrop late={left.late} />
      <View style={styles.liveTop}>
        <View style={styles.flex}>
          <Text style={styles.liveKicker}>● {t("onTripNow").toUpperCase()}</Text>
          <Text style={styles.liveName} numberOfLines={1}>
            {vehicleName(vehicle)}
          </Text>
          <Text style={styles.liveClock}>
            {fill(t(left.late ? "lateBy" : "returnIn"), { time: left.text })}
          </Text>
        </View>
        <Photo vehicle={vehicle} size={72} />
      </View>
      <View style={styles.track}>
        <View style={[styles.trackFill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      <Text style={styles.liveDates}>
        {shortDay(row.pickupAt)}, {timeOfDay(row.pickupAt)} → {shortDay(row.returnAt)},{" "}
        {timeOfDay(row.returnAt)}
      </Text>
      <View style={styles.liveActions}>
        <LiveButton label={t("showTrip")} onPress={() => openTrip(row.id)} strong />
        {vehicle ? (
          <LiveButton
            label={t("directions")}
            onPress={() => openDirections(vehicle.pickup.latitude, vehicle.pickup.longitude)}
          />
        ) : null}
        <LiveButton label={t("sos")} onPress={() => router.push("/sos" as Href)} />
      </View>
    </View>
  );
}

function LiveButton({
  label,
  onPress,
  strong = false,
}: {
  label: string;
  onPress: () => void;
  strong?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.liveButton,
        strong ? styles.liveButtonStrong : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.liveButtonText, strong ? styles.liveButtonTextStrong : null]}>
        {label}
      </Text>
    </Pressable>
  );
}

const TONE: Partial<Record<BookingStatus, { bg: string; ink: string }>> = {
  CONFIRMED: { bg: colors.okSoft, ink: colors.ok },
  ON_TRIP: { bg: colors.okSoft, ink: colors.ok },
  COMPLETED: { bg: colors.mist, ink: colors.muted },
  REQUESTED: { bg: colors.blueSoft, ink: colors.blue },
  PAYMENT_PENDING: { bg: "#fff7e6", ink: "#b45309" },
  INCIDENT: { bg: colors.dangerSoft, ink: colors.danger },
  DISPUTED: { bg: colors.dangerSoft, ink: colors.danger },
};

/** One trip as a card: status, when it starts, the dates, the shop and what to pay. */
function TripRow({
  row,
  vehicle,
  now,
  past = false,
}: {
  row: Row;
  vehicle: Hit | undefined;
  now: number;
  past?: boolean;
}) {
  const tone = TONE[row.status] ?? { bg: colors.mist, ink: colors.muted };
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${vehicleName(vehicle)}, ${statusText(row.status)}`}
      onPress={() => openTrip(row.id)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <View style={styles.row}>
        <Photo vehicle={vehicle} size={64} />
        <View style={styles.flex}>
          <View style={styles.chipRow}>
            <Text style={[styles.chip, { backgroundColor: tone.bg, color: tone.ink }]}>
              {statusText(row.status)}
            </Text>
            {!past && row.status !== "ON_TRIP" ? (
              <Text style={styles.soon}>{startsIn(row.pickupAt, now)}</Text>
            ) : null}
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {vehicleName(vehicle)}
          </Text>
          <Text style={styles.dates} numberOfLines={1}>
            {longDay(row.pickupAt)} → {shortDay(row.returnAt)} · {tripLength(row)}
          </Text>
          <Text style={styles.shop} numberOfLines={1}>
            {vehicle ? `${vehicle.partner.shopName} · ` : ""}
            {formatPaise(row.payAtPickupPaise)} {t("payAtPickupShort")}
          </Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>
      {past && vehicle ? (
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: "/vehicles/[id]", params: { id: vehicle.id } } as Href)
          }
          style={({ pressed }) => [styles.again, pressed ? styles.pressed : null]}
        >
          <Text style={styles.againText}>↻ {t("bookAgain")}</Text>
        </Pressable>
      ) : null}
    </Pressable>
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
  page: { flexGrow: 1, gap: 12, padding: 16, paddingBottom: 32 + TAB_BAR_SPACE },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.navy, fontSize: 26, fontWeight: "900", letterSpacing: -0.4 },
  plus: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: colors.blue,
    ...shadow,
  },
  plusText: { color: colors.white, fontSize: 26, fontWeight: "600", lineHeight: 28 },
  group: {
    marginTop: 6,
    color: colors.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  live: {
    gap: 12,
    borderRadius: 22,
    backgroundColor: "#0f7a3d",
    padding: 16,
    shadowColor: "#0f7a3d",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  liveLate: { backgroundColor: "#b42318", shadowColor: "#b42318" },
  liveTop: { flexDirection: "row", gap: 12, alignItems: "center" },
  liveKicker: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "800", letterSpacing: 0.6 },
  liveName: { color: colors.white, fontSize: 20, fontWeight: "900", marginTop: 2 },
  liveClock: { color: colors.white, fontSize: 15, fontWeight: "700", marginTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.25)", overflow: "hidden" },
  trackFill: { height: 6, borderRadius: 3, backgroundColor: colors.white },
  liveDates: { color: "rgba(255,255,255,0.9)", fontSize: 13 },
  liveActions: { flexDirection: "row", gap: 8 },
  liveButton: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  liveButtonStrong: { backgroundColor: colors.white },
  liveButtonText: { color: colors.white, fontSize: 14, fontWeight: "700" },
  liveButtonTextStrong: { color: colors.navy },
  card: {
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 12,
    ...shadow,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  photoBox: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  photo: { width: "92%", height: "92%" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 },
  chip: {
    overflow: "hidden",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: "800",
  },
  soon: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  name: { color: colors.navy, fontSize: 16, fontWeight: "800", marginTop: 4 },
  dates: { color: colors.navy, fontSize: 13, marginTop: 1 },
  shop: { color: colors.muted, fontSize: 12, marginTop: 1 },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300" },
  again: {
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.blueSoft,
  },
  againText: { color: colors.blue, fontSize: 14, fontWeight: "800" },
  empty: { alignItems: "stretch", gap: 10, paddingVertical: 28 },
  emptyArt: { alignSelf: "center", width: 120, height: 120 / ratio.feature },
  center: { textAlign: "center" },
});
