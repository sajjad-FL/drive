import { useState } from "react";
import {
  DRIVING_LICENCE_CONSENT,
  LAUNCH_VEHICLE_TYPES,
  kolkataIso,
} from "@drivekhom/shared";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError } from "@/auth/api";
import { saveLicence } from "@/customer/data";
import { takePrivatePhoto } from "@/customer/device";
import { t } from "@/i18n";
import { Button, colors } from "@/ui";

export default function LicenceScreen() {
  const [fileKey, setFileKey] = useState("");
  const [contentType, setContentType] = useState("image/jpeg");
  const [expires, setExpires] = useState("");
  const [kinds, setKinds] = useState<string[]>([...LAUNCH_VEHICLE_TYPES]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>{t("licenceTitle")}</Text>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        onPress={() => setAgreed((current) => !current)}
        style={styles.agree}
      >
        <Text style={styles.agreeText}>{DRIVING_LICENCE_CONSENT}</Text>
      </Pressable>
      <Button
        label={t("takePhoto")}
        tone="navy"
        disabled={!agreed}
        onPress={() => {
          if (!agreed) return;
          setError("");
          void takePrivatePhoto()
            .then((photo) => {
              if (!photo) {
                setError(t("cameraOff"));
                return;
              }
              setFileKey(photo.fileKey);
              setContentType(photo.contentType);
            })
            .catch((caught: unknown) => {
              setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
            });
        }}
      />
      <Text style={styles.label}>{t("validUntil")}</Text>
      <TextInput
        accessibilityLabel={t("validUntil")}
        value={expires}
        onChangeText={setExpires}
        placeholder="2027-01-01"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        style={styles.input}
      />
      <View style={styles.row}>
        {LAUNCH_VEHICLE_TYPES.map((type) => {
          const selected = kinds.includes(type);
          return (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                setKinds((current) =>
                  current.includes(type)
                    ? current.filter((item) => item !== type)
                    : [...current, type],
                );
              }}
              style={[styles.chip, selected ? styles.chipOn : null]}
            >
              <Text style={[styles.chipText, selected ? styles.chipTextOn : null]}>
                {type}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={pending ? t("pleaseWait") : t("saveLicence")}
        disabled={pending || !fileKey}
        onPress={() => {
          const expiresAt = kolkataIso(`${expires}T23:59`);
          if (!expiresAt || kinds.length === 0) {
            setError(t("badDates"));
            return;
          }
          setPending(true);
          setError("");
          void saveLicence({ fileKey, contentType, expiresAt, vehicleTypes: kinds })
            .then(() => router.back())
            .catch((caught: unknown) => {
              setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
              setPending(false);
            });
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.canvas },
  title: { color: colors.navy, fontSize: 32, fontWeight: "700" },
  label: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
  agree: {
    minHeight: 56,
    justifyContent: "center",
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.navy,
    padding: 12,
  },
  agreeText: { color: colors.navy, fontSize: 16, lineHeight: 22 },
  row: { flexDirection: "row", gap: 8 },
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
