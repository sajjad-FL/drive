import { useState } from "react";
import {
  LAUNCH_VEHICLE_TYPES,
  LOCALITIES,
  kolkataDay,
  kolkataIso,
} from "@drivekhom/shared";
import { type Href, router } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError } from "@/auth/api";
import { askPlace } from "@/customer/device";
import { t } from "@/i18n";
import { Button, colors } from "@/ui";

function tomorrow(): string {
  return kolkataDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export function SearchForm() {
  const [pickupDate, setPickupDate] = useState(tomorrow);
  const [pickupTime, setPickupTime] = useState("09:00");
  const [returnDate, setReturnDate] = useState(tomorrow);
  const [returnTime, setReturnTime] = useState("18:00");
  const [kind, setKind] = useState("");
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
        latitude: place.latitude == null ? "" : String(place.latitude),
        longitude: place.longitude == null ? "" : String(place.longitude),
        locality: place.locality ?? "",
      },
    } as Href);
  }

  return (
    <View style={styles.form}>
      <Field
        label={t("pickup")}
        date={pickupDate}
        time={pickupTime}
        onDate={setPickupDate}
        onTime={setPickupTime}
      />
      <Field
        label={t("return")}
        date={returnDate}
        time={returnTime}
        onDate={setReturnDate}
        onTime={setReturnTime}
      />
      <View style={styles.row}>
        <Chip label={t("anyType")} selected={kind === ""} onPress={() => setKind("")} />
        {LAUNCH_VEHICLE_TYPES.map((type) => (
          <Chip
            key={type}
            label={type}
            selected={kind === type}
            onPress={() => setKind(type)}
          />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={pending ? t("pleaseWait") : t("nearest")}
        disabled={pending}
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
          {LOCALITIES.map((place) => (
            <Button
              key={place.name}
              label={place.name}
              tone="navy"
              onPress={() => go({ locality: place.name })}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Field({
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
    <View style={styles.form}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={`${label} ${t("date")}`}
        value={date}
        onChangeText={onDate}
        autoCapitalize="none"
        style={styles.input}
      />
      <TextInput
        accessibilityLabel={`${label} ${t("time")}`}
        value={time}
        onChangeText={onTime}
        autoCapitalize="none"
        style={styles.input}
      />
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : null]}
    >
      <Text style={[styles.chipText, selected ? styles.chipTextOn : null]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  label: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  hint: { color: colors.muted, fontSize: 16 },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.navy,
    paddingHorizontal: 16,
  },
  chipOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  chipText: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  chipTextOn: { color: colors.white },
  error: { color: colors.danger, fontSize: 16, fontWeight: "700" },
});
