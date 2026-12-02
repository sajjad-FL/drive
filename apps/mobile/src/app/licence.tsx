import { useState } from "react";
import {
  DRIVING_LICENCE_CONSENT,
  BOOKABLE_VEHICLE_TYPES,
  kolkataIso,
} from "@drivekhom/shared";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { saveLicence } from "@/customer/data";
import { takePrivatePhoto } from "@/customer/device";
import { t } from "@/i18n";
import { Button, Card, Chip, colors, ErrorText, Field, radius, Screen, type } from "@/ui";

export default function LicenceScreen() {
  const [fileKey, setFileKey] = useState("");
  const [contentType, setContentType] = useState("image/jpeg");
  const [expires, setExpires] = useState("");
  const [kinds, setKinds] = useState<string[]>([...BOOKABLE_VEHICLE_TYPES]);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <ErrorText text={error} />
          <Button
            label={pending ? t("pleaseWait") : t("saveLicence")}
            disabled={pending || !fileKey}
            block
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
                  setError(
                    caught instanceof ApiError ? caught.message : t("somethingWrong"),
                  );
                  setPending(false);
                });
            }}
          />
        </View>
      }
    >
      <Text style={type.muted}>{t("licenceIntro")}</Text>

      <Card>
        <Step number={1} title={t("licenceConsent")} done={agreed} />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          onPress={() => setAgreed((current) => !current)}
          style={[styles.agree, agreed ? styles.agreeOn : null]}
        >
          <View style={[styles.box, agreed ? styles.boxOn : null]}>
            {agreed ? <Text style={styles.tick}>✓</Text> : null}
          </View>
          <Text style={styles.agreeText}>{DRIVING_LICENCE_CONSENT}</Text>
        </Pressable>
      </Card>

      <Card>
        <Step number={2} title={t("takePhoto")} done={Boolean(fileKey)} />
        <Button
          label={fileKey ? t("retakePhoto") : t("takePhoto")}
          tone={fileKey ? "outline" : "blue"}
          block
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
                setError(
                  caught instanceof ApiError ? caught.message : t("somethingWrong"),
                );
              });
          }}
        />
      </Card>

      <Card>
        <Step number={3} title={t("licenceDetails")} done={Boolean(expires)} />
        <Field
          label={t("validUntil")}
          accessibilityLabel={t("validUntil")}
          value={expires}
          onChangeText={setExpires}
          placeholder="2027-01-01"
          autoCapitalize="none"
        />
        <Text style={styles.label}>{t("licenceCovers")}</Text>
        <View style={styles.row}>
          {BOOKABLE_VEHICLE_TYPES.map((kind) => (
            <Chip
              key={kind}
              label={
                kind === "scooter"
                  ? t("scooters")
                  : kind === "bike"
                    ? t("bikes")
                    : t("cars")
              }
              selected={kinds.includes(kind)}
              onPress={() => {
                setKinds((current) =>
                  current.includes(kind)
                    ? current.filter((item) => item !== kind)
                    : [...current, kind],
                );
              }}
            />
          ))}
        </View>
      </Card>
    </Screen>
  );
}

function Step({ number, title, done }: { number: number; title: string; done: boolean }) {
  return (
    <View style={styles.step}>
      <View style={[styles.stepDot, done ? styles.stepDone : null]}>
        <Text style={styles.stepNumber}>{done ? "✓" : number}</Text>
      </View>
      <Text style={type.h3}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  step: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepDot: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: colors.navy,
  },
  stepDone: { backgroundColor: colors.ok },
  stepNumber: { color: colors.white, fontSize: 13, fontWeight: "800" },
  agree: {
    flexDirection: "row",
    gap: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 12,
  },
  agreeOn: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  box: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.muted,
    backgroundColor: colors.white,
  },
  boxOn: { borderColor: colors.blue, backgroundColor: colors.blue },
  tick: { color: colors.white, fontSize: 14, fontWeight: "900" },
  agreeText: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 20 },
  label: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
