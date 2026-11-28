import { useEffect, useState } from "react";
import { formatPaise, kolkataDay, kolkataLabel } from "@drivekhom/shared";
import { type Href, Link } from "expo-router";
import { Pressable, Text, TextInput, View } from "react-native";
import { ApiError } from "@/auth/api";
import { fill, t } from "@/i18n";
import { Button, colors, Notice } from "@/ui";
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
    <View style={page.page}>
      <Text style={page.title}>{desk.shopName}</Text>
      {error ? <Text style={page.error}>{error}</Text> : null}
      <Text style={page.title}>{t("newRequests")}</Text>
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
      <Text style={page.title}>{t("todayTitle")}</Text>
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
      <Text style={page.title}>{t("earnings")}</Text>
      <Bucket title={t("earnedDone")} bucket={desk.earnings.completed} shop />
      <Bucket title={t("earnedOpen")} bucket={desk.earnings.open} shop />
      <Bucket title={t("earnedNoShow")} bucket={desk.earnings.noShow} shop={false} />
      <Link href={"/partner/calendar" as Href} asChild>
        <Pressable accessibilityRole="link" style={link}>
          <Text style={linkText}>{t("calendar")}</Text>
        </Pressable>
      </Link>
      <Link href={"/partner/vehicle" as Href} asChild>
        <Pressable accessibilityRole="link" style={link}>
          <Text style={linkText}>{t("vehicles")}</Text>
        </Pressable>
      </Link>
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
    <View style={page.page}>
      <Text style={page.title}>{name}</Text>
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
        onPress={() => run(() => acceptRequest(booking.id))}
      />
      <TextInput
        accessibilityLabel={t("rejectReason")}
        value={reason}
        onChangeText={setReason}
        placeholder={t("rejectReason")}
        placeholderTextColor={colors.muted}
        style={input}
      />
      <Button
        label={t("reject")}
        tone="navy"
        disabled={pending}
        onPress={() => {
          if (reason.trim() === "") {
            setError(t("rejectReason"));
            return;
          }
          run(() => rejectRequest(booking.id, reason.trim()));
        }}
      />
      {error ? <Text style={page.error}>{error}</Text> : null}
    </View>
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
    <View style={page.page}>
      <Text style={page.body}>{title}</Text>
      {rows.length === 0 ? <Text style={page.body}>{t("noneToday")}</Text> : null}
      {rows.map((booking) => (
        <Link
          key={booking.id}
          href={{ pathname: path, params: { id: booking.id } } as Href}
          asChild
        >
          <Pressable accessibilityRole="link">
            <Text style={page.body}>
              {vehicleName(desk, booking.vehicleId)} · {kolkataLabel(booking.pickupAt)}
            </Text>
          </Pressable>
        </Link>
      ))}
    </View>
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
    <View style={page.page}>
      <Text style={page.body}>{title}</Text>
      <Text style={page.body}>
        {fill(t("tripCount"), { count: String(bucket.trips) })}
      </Text>
      {shop ? (
        <Text style={page.body}>
          {fill(t("shopAmount"), { amount: formatPaise(bucket.partnerPaise) })}
        </Text>
      ) : null}
      <Text style={page.body}>
        {fill(t("feeAmount"), { amount: formatPaise(bucket.commissionPaise) })}
      </Text>
    </View>
  );
}

const link = {
  minHeight: 56,
  justifyContent: "center" as const,
  borderRadius: 999,
  borderWidth: 2,
  borderColor: colors.navy,
  paddingHorizontal: 18,
};

const linkText = { color: colors.navy, fontSize: 16, fontWeight: "700" as const };

const input = {
  minHeight: 56,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: colors.line,
  paddingHorizontal: 16,
  color: colors.navy,
  fontSize: 18,
};
