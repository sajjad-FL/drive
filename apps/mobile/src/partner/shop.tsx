import { useEffect, useState } from "react";
import { formatPaise, kolkataDay, kolkataLabel } from "@drivekhom/shared";
import { type Href, Link, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { fill, t } from "@/i18n";
import {
  Button,
  Card,
  colors,
  ErrorText,
  Field,
  ListRow,
  Notice,
  Pill,
  radius,
  SectionHeader,
} from "@/ui";
import {
  acceptRequest,
  rejectRequest,
  vehicleName,
  type MoneyBucket,
  type ShopBooking,
  type ShopDesk as Desk,
} from "./api";
import { page } from "./form";
import { useDesk } from "./use-desk";

function todayKey(): string {
  return kolkataDay(new Date());
}

export function ShopDesk() {
  const { desk, error, loading, reload } = useDesk();
  const [today] = useState(todayKey);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (loading) return <Notice fill={false} text={t("loading")} />;
  if (!desk) {
    return (
      <Notice
        fill={false}
        text={error || t("somethingWrong")}
        action={t("tryAgain")}
        onAction={reload}
      />
    );
  }

  const requests = desk.bookings.filter((booking) => booking.status === "REQUESTED");
  const pickups = desk.bookings.filter(
    (booking) =>
      booking.status === "CONFIRMED" && kolkataDay(new Date(booking.pickupAt)) <= today,
  );
  const returns = desk.bookings.filter(
    (booking) =>
      booking.status === "ON_TRIP" && kolkataDay(new Date(booking.returnAt)) <= today,
  );

  return (
    <View style={styles.desk}>
      <Card style={styles.shopCard}>
        <Text style={styles.shopName}>{desk.shopName}</Text>
        <View style={styles.stats}>
          <Stat value={String(requests.length)} label={t("newRequests")} />
          <Stat value={String(pickups.length)} label={t("todayPickups")} />
          <Stat value={String(returns.length)} label={t("todayReturns")} />
        </View>
      </Card>
      <ErrorText text={error} />
      <SectionHeader title={t("newRequests")} />
      {requests.length === 0 ? <Text style={page.body}>{t("noRequests")}</Text> : null}
      {requests.map((booking) => (
        <RequestCard
          key={booking.id}
          booking={booking}
          name={vehicleName(desk, booking.vehicleId)}
          now={now}
          onDone={reload}
        />
      ))}
      <SectionHeader title={t("todayTitle")} />
      <Due
        title={t("todayPickups")}
        rows={pickups}
        desk={desk}
        path="/partner/handover/[id]"
      />
      <Due
        title={t("todayReturns")}
        rows={returns}
        desk={desk}
        path="/partner/return/[id]"
      />
      <SectionHeader title={t("earnings")} />
      <Bucket title={t("earnedDone")} bucket={desk.earnings.completed} shop />
      <Bucket title={t("earnedOpen")} bucket={desk.earnings.open} shop />
      <Bucket title={t("earnedNoShow")} bucket={desk.earnings.noShow} shop={false} />
      <SectionHeader title={t("manageShop")} />
      <Card>
        <ListRow
          glyph="▦"
          title={t("calendar")}
          onPress={() => router.push("/partner/calendar" as Href)}
        />
        <ListRow
          glyph="⛟"
          title={t("vehicles")}
          onPress={() => router.push("/partner/vehicle" as Href)}
        />
      </Card>
    </View>
  );
}

function RequestCard({
  booking,
  name,
  now,
  onDone,
}: {
  booking: ShopBooking;
  name: string;
  now: number;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function run(task: () => Promise<void>) {
    setPending(true);
    setError("");
    void task()
      .then(onDone)
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
      })
      .finally(() => setPending(false));
  }

  return (
    <Card>
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle}>{name}</Text>
        <Pill label={t("statusRequested")} />
      </View>
      <Text style={page.body}>
        {kolkataLabel(booking.pickupAt)} – {kolkataLabel(booking.returnAt)}
      </Text>
      <Countdown acceptBy={booking.acceptBy} now={now} />
      <Text style={page.body}>
        {fill(t("collectLocked"), {
          rent: formatPaise(booking.partnerPayablePaise),
          deposit: formatPaise(booking.depositPaise),
        })}
      </Text>
      <Button
        label={pending ? t("pleaseWait") : t("accept")}
        disabled={pending}
        block
        onPress={() => run(() => acceptRequest(booking.id))}
      />
      <Field
        accessibilityLabel={t("rejectReason")}
        value={reason}
        onChangeText={setReason}
        placeholder={t("rejectReason")}
      />
      <Button
        label={t("reject")}
        tone="outline"
        block
        disabled={pending}
        onPress={() => {
          if (reason.trim() === "") {
            setError(t("rejectReason"));
            return;
          }
          run(() => rejectRequest(booking.id, reason.trim()));
        }}
      />
      <ErrorText text={error} />
    </Card>
  );
}

function Countdown({ acceptBy, now }: { acceptBy?: string; now: number }) {
  if (!acceptBy) return <Text style={page.body}>{t("acceptMissing")}</Text>;
  const when = fill(t("acceptBy"), { when: kolkataLabel(acceptBy) });
  if (now === 0) return <Text style={page.body}>{when}</Text>;
  const left = new Date(acceptBy).getTime() - now;
  if (left <= 0) return <Text style={page.body}>{t("acceptPassed")}</Text>;
  const minutes = Math.floor(left / 60_000);
  const seconds = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  return (
    <Text style={page.body}>
      {when} {fill(t("acceptLeft"), { minutes: String(minutes), seconds })}
    </Text>
  );
}

function Due({
  title,
  rows,
  desk,
  path,
}: {
  title: string;
  rows: ShopBooking[];
  desk: Desk;
  path: "/partner/handover/[id]" | "/partner/return/[id]";
}) {
  return (
    <Card>
      <Text style={styles.cardTitle}>{title}</Text>
      {rows.length === 0 ? <Text style={page.body}>{t("noneToday")}</Text> : null}
      {rows.map((booking) => (
        <Link
          key={booking.id}
          href={{ pathname: path, params: { id: booking.id } } as Href}
          asChild
        >
          <Pressable accessibilityRole="link" style={styles.dueRow}>
            <View style={styles.flex}>
              <Text style={styles.dueName}>{vehicleName(desk, booking.vehicleId)}</Text>
              <Text style={styles.dueWhen}>{kolkataLabel(booking.pickupAt)}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
      ))}
    </Card>
  );
}

function Bucket({
  title,
  bucket,
  shop,
}: {
  title: string;
  bucket: MoneyBucket;
  shop: boolean;
}) {
  return (
    <Card>
      <View style={styles.cardTop}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.trips}>
          {fill(t("tripCount"), { count: String(bucket.trips) })}
        </Text>
      </View>
      {shop ? (
        <Text style={page.body}>
          {fill(t("shopAmount"), { amount: formatPaise(bucket.partnerPaise) })}
        </Text>
      ) : null}
      <Text style={page.body}>
        {fill(t("feeAmount"), { amount: formatPaise(bucket.commissionPaise) })}
      </Text>
    </Card>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  desk: { gap: 12 },
  flex: { flex: 1 },
  shopCard: { backgroundColor: colors.navy, borderColor: colors.navy },
  shopName: { color: colors.white, fontSize: 22, fontWeight: "900" },
  stats: { flexDirection: "row", gap: 8 },
  stat: {
    flex: 1,
    gap: 2,
    borderRadius: radius.md,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    padding: 10,
  },
  statValue: { color: colors.white, fontSize: 22, fontWeight: "900" },
  statLabel: { color: "#c9d8f8", fontSize: 11, fontWeight: "700" },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: { flexShrink: 1, color: colors.navy, fontSize: 17, fontWeight: "800" },
  trips: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  dueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
  },
  dueName: { color: colors.navy, fontSize: 15, fontWeight: "700" },
  dueWhen: { color: colors.muted, fontSize: 13 },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300" },
});
