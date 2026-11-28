import { useState } from "react";
import {
  BOOKABLE_VEHICLE_TYPES,
  LOCALITIES,
  kolkataDay,
  kolkataIso,
} from "@drivekhom/shared";
import { type Href, router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { askPlace } from "@/customer/device";
import { t } from "@/i18n";
import { Button, Chip, colors, ErrorText, Field, radius } from "@/ui";

function tomorrow(): string {
  return kolkataDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export function SearchForm({
  initialType = "",
  title = true,
}: {
  initialType?: string;
  title?: boolean;
}) {
  const [pickupDate, setPickupDate] = useState(tomorrow);
  const [pickupTime, setPickupTime] = useState("09:00");
  const [returnDate, setReturnDate] = useState(tomorrow);
  const [returnTime, setReturnTime] = useState("18:00");
  const [kind, setKind] = useState(initialType);
  const [query, setQuery] = useState("");
  const [choosePlace, setChoosePlace] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function go(place: { latitude?: number; longitude?: number; locality?: string }) {
    const pickupAt = kolkataIso(`${pickupDate}T${pickupTime}`);
    const returnAt = kolkataIso(`${returnDate}T${returnTime}`);
    if (!pickupAt || !returnAt || Date.parse(returnAt) <= Date.parse(pickupAt)) {
      setError(t("badDates"));
      return;
    }
    router.push({
      pathname: "/results",
      params: {
        pickupAt,
        returnAt,
        type: kind,
        q: query.trim(),
        latitude: place.latitude == null ? "" : String(place.latitude),
        longitude: place.longitude == null ? "" : String(place.longitude),
        locality: place.locality ?? "",
      },
    } as Href);
  }

  return (
    <View style={styles.form}>
      {title ? <Text style={styles.title}>{t("findRide")}</Text> : null}
      <Field
        accessibilityLabel={t("searchDealers")}
        placeholder={t("searchPlaceholder")}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        returnKeyType="search"
      />
      <When
        label={t("pickup")}
        date={pickupDate}
        time={pickupTime}
        onDate={setPickupDate}
        onTime={setPickupTime}
      />
      <When
        label={t("return")}
        date={returnDate}
        time={returnTime}
        onDate={setReturnDate}
        onTime={setReturnTime}
      />
      <View style={styles.row}>
        <Chip label={t("anyType")} selected={kind === ""} onPress={() => setKind("")} />
        {BOOKABLE_VEHICLE_TYPES.map((type) => (
          <Chip
            key={type}
            label={
              type === "scooter"
                ? t("scooters")
                : type === "bike"
                  ? t("bikes")
                  : t("cars")
            }
            selected={kind === type}
            onPress={() => setKind(type)}
          />
        ))}
      </View>
      <ErrorText text={error} />
      <Button
        label={pending ? t("pleaseWait") : t("findVehicles")}
        disabled={pending}
        block
        onPress={() => {
          setPending(true);
          setError("");
          void askPlace()
            .then((place) => {
              if (!place) {
                setChoosePlace(true);
                return;
              }
              go(place);
            })
            .catch((caught: unknown) => {
              setError(
                caught instanceof ApiError && !caught.offline
                  ? caught.message
                  : t("offline"),
              );
            })
            .finally(() => setPending(false));
        }}
      />
      {choosePlace ? (
        <View style={styles.form}>
          <Text style={styles.hint}>{t("pickLocality")}</Text>
          <View style={styles.row}>
            {LOCALITIES.map((place) => (
              <Chip
                key={place.name}
                label={place.name}
                selected={false}
                onPress={() => go({ locality: place.name })}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function When({
  label,
  date,
  time,
  onDate,
  onTime,
}: {
  label: string;
  date: string;
  time: string;
  onDate: (value: string) => void;
  onTime: (value: string) => void;
}) {
  return (
    <View style={styles.when}>
      <Text style={styles.whenLabel}>{label}</Text>
      <View style={styles.whenRow}>
        <View style={styles.date}>
          <Field
            accessibilityLabel={`${label} ${t("date")}`}
            value={date}
            onChangeText={onDate}
            autoCapitalize="none"
            placeholder="YYYY-MM-DD"
          />
        </View>
        <View style={styles.time}>
          <Field
            accessibilityLabel={`${label} ${t("time")}`}
            value={time}
            onChangeText={onTime}
            autoCapitalize="none"
            placeholder="HH:MM"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  title: { color: colors.navy, fontSize: 17, fontWeight: "800" },
  hint: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  when: {
    gap: 6,
    borderRadius: radius.md,
    backgroundColor: colors.mist,
    padding: 10,
  },
  whenLabel: { color: colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  whenRow: { flexDirection: "row", gap: 8 },
  date: { flex: 3 },
  time: { flex: 2 },
});
