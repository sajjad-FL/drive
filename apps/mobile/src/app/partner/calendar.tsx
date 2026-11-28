import { useState } from "react";
import { kolkataDay, kolkataIso, kolkataLabel } from "@drivekhom/shared";
import { Pressable, ScrollView, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { t } from "@/i18n";
import { statusText } from "@/customer/data";
import { Button, colors, Notice } from "@/ui";
import { removeBlock, saveBlock, vehicleName } from "@/partner/api";
import { Field, page } from "@/partner/form";
import { useDesk } from "@/partner/use-desk";

function todayKey(): string {
  return kolkataDay(new Date());
}

export default function CalendarScreen() {
  const { desk, error, loading, reload } = useDesk();
  const [day, setDay] = useState(todayKey);
  const [vehicleId, setVehicleId] = useState("");
  const [fromDate, setFromDate] = useState(todayKey);
  const [fromTime, setFromTime] = useState("09:00");
  const [toDate, setToDate] = useState(todayKey);
  const [toTime, setToTime] = useState("18:00");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);

  if (loading) return <Notice text={t("loading")} />;
  if (!desk)
    return (
      <Notice
        text={error || t("somethingWrong")}
        action={t("tryAgain")}
        onAction={reload}
      />
    );

  const chosen = vehicleId || desk.vehicles[0]?.id || "";
  const bookings = desk.bookings.filter((booking) =>
    covers(booking.pickupAt, booking.returnAt, day),
  );
  const blocks = desk.blocks.filter((block) => covers(block.from, block.to, day));

  function run(task: () => Promise<void>) {
    setPending(true);
    setNote("");
    void task()
      .then(reload)
      .catch((caught: unknown) => {
        setNote(caught instanceof ApiError ? caught.message : t("somethingWrong"));
      })
      .finally(() => setPending(false));
  }

  return (
    <ScrollView contentContainerStyle={page.page}>
      <Text style={page.title}>{t("calendar")}</Text>
      <Field label={t("date")} value={day} onChange={setDay} />
      {bookings.length === 0 && blocks.length === 0 ? (
        <Text style={page.body}>{t("nothingThatDay")}</Text>
      ) : null}
      {bookings.map((booking) => (
        <Text key={booking.id} style={page.body}>
          {vehicleName(desk, booking.vehicleId)} · {statusText(booking.status)} ·{" "}
          {kolkataLabel(booking.pickupAt)} – {kolkataLabel(booking.returnAt)}
        </Text>
      ))}
      <Text style={page.title}>{t("blockedTime")}</Text>
      {blocks.length === 0 ? <Text style={page.body}>{t("noBlocks")}</Text> : null}
      {blocks.map((block) => (
        <View key={block.id} style={page.page}>
          <Text style={page.body}>
            {vehicleName(desk, block.vehicleId)} · {kolkataLabel(block.from)} –{" "}
            {kolkataLabel(block.to)}
          </Text>
          <Button
            label={t("removeBlock")}
            tone="navy"
            disabled={pending}
            onPress={() => run(() => removeBlock(block.vehicleId, block.id))}
          />
        </View>
      ))}
      {desk.vehicles.length === 0 ? null : (
        <>
          <View style={page.row}>
            {desk.vehicles.map((vehicle) => {
              const on = chosen === vehicle.id;
              return (
                <Pressable
                  key={vehicle.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => setVehicleId(vehicle.id)}
                  style={{
                    minHeight: 48,
                    justifyContent: "center",
                    borderRadius: 999,
                    borderWidth: 2,
                    borderColor: on ? colors.blue : colors.navy,
                    backgroundColor: on ? colors.blue : colors.white,
                    paddingHorizontal: 16,
                  }}
                >
                  <Text
                    style={{ color: on ? colors.white : colors.navy, fontWeight: "700" }}
                  >
                    {vehicle.brand} {vehicle.model}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Field label={t("from")} value={fromDate} onChange={setFromDate} />
          <Field label={t("time")} value={fromTime} onChange={setFromTime} />
          <Field label={t("to")} value={toDate} onChange={setToDate} />
          <Field label={t("time")} value={toTime} onChange={setToTime} />
          <Button
            label={pending ? t("pleaseWait") : t("addBlock")}
            disabled={pending || !chosen}
            onPress={() => {
              const from = kolkataIso(`${fromDate}T${fromTime}`);
              const to = kolkataIso(`${toDate}T${toTime}`);
              if (!from || !to || Date.parse(to) <= Date.parse(from)) {
                setNote(t("badDates"));
                return;
              }
              run(() => saveBlock(chosen, from, to));
            }}
          />
        </>
      )}
      {note ? <Text style={page.error}>{note}</Text> : null}
      {error ? <Text style={page.error}>{error}</Text> : null}
    </ScrollView>
  );
}

function covers(from: string, to: string, day: string): boolean {
  return kolkataDay(new Date(from)) <= day && kolkataDay(new Date(to)) >= day;
}
