import { useEffect, useState } from "react";
import { formatPaise, kolkataLabel } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import {
  createTrip,
  loadVehicle,
  quoteTrip,
  type Hit,
  type PriceLine,
} from "@/customer/data";
import { payBookingFee } from "@/customer/device";
import { fill, t } from "@/i18n";
import { Button, colors, Notice } from "@/ui";

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function vehicleId(value: string): string {
  const match = /-([a-f0-9]{24})$/i.exec(value);
  return (match?.[1] ?? value).toLowerCase();
}

export default function VehicleScreen() {
  const params = useLocalSearchParams<{
    id: string;
    pickupAt?: string;
    returnAt?: string;
  }>();
  const id = vehicleId(one(params.id));
  const pickupAt = one(params.pickupAt);
  const returnAt = one(params.returnAt);
  const [vehicle, setVehicle] = useState<Hit | null>(null);
  const [lines, setLines] = useState<PriceLine[] | null>(null);
  const [payNow, setPayNow] = useState(0);
  const [payAtPickup, setPayAtPickup] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void loadVehicle(id)
      .then(async (next) => {
        if (cancelled) return;
        setVehicle(next);
        if (!pickupAt || !returnAt) return;
        const price = await quoteTrip({ vehicleId: id, pickupAt, returnAt });
        if (cancelled) return;
        setLines(price.lines);
        setPayNow(price.payNowPaise);
        setPayAtPickup(price.payAtPickupPaise);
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
  }, [id, pickupAt, returnAt]);

  if (error && !vehicle) return <Notice text={error} />;
  if (!vehicle) return <Notice text={t("loading")} />;
  const fuel =
    vehicle.fuelRule === "full_to_full"
      ? t("fullToFull")
      : vehicle.fuelRule === "same_level"
        ? t("sameLevel")
        : vehicle.fuelRule;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.card}>
        {vehicle.photoUrl ? (
          <Image
            source={{ uri: vehicle.photoUrl }}
            style={styles.photo}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <Text style={styles.title}>
          {vehicle.brand} {vehicle.model}
        </Text>
        <Text style={styles.rate}>
          {fill(t("dayRate"), { price: formatPaise(vehicle.pricePerDayPaise) })}
        </Text>
        <Text style={styles.label}>{t("selectDates")}</Text>
        <Text style={styles.body}>
          {pickupAt && returnAt
            ? `${kolkataLabel(pickupAt)} – ${kolkataLabel(returnAt)}`
            : t("searchDealers")}
        </Text>
        <Text style={styles.label}>{t("pickup")}</Text>
        <Text style={styles.chip}>{t("pickupFromDealer")}</Text>
        <Text
          accessibilityRole="link"
          style={styles.body}
          onPress={() =>
            router.push({
              pathname: "/partners/[id]",
              params: { id: vehicle.partner.id },
            } as Href)
          }
        >
          {vehicle.partner.shopName}
        </Text>
        <Text style={styles.body}>
          {fill(t("included"), { km: String(vehicle.includedKmPerDay) })}
        </Text>
        <Text style={styles.body}>
          {fill(t("extraKm"), { price: formatPaise(vehicle.extraKmRatePaise) })}
        </Text>
        <Text style={styles.body}>
          {fill(t("lateFee"), { price: formatPaise(vehicle.lateFeePerHourPaise) })}
        </Text>
        <Text style={styles.body}>
          {t("fuel")}: {fuel}
        </Text>
        <Text style={styles.body}>
          {vehicle.reviewCount === 0 || vehicle.rating == null
            ? t("newListing")
            : String(vehicle.rating)}
        </Text>
        {lines?.map((line) => (
          <Text key={line.label} style={styles.body}>
            {line.label} · {line.detail} · {formatPaise(line.paise)}
          </Text>
        ))}
        {lines ? (
          <>
            <Text style={styles.body}>
              {t("payNow")} {formatPaise(payNow)}
            </Text>
            <Text style={styles.body}>
              {t("payPickup")} {formatPaise(payAtPickup)}
            </Text>
          </>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {error.toLowerCase().includes("licence") ? (
          <Button
            label={t("licenceTitle")}
            onPress={() =>
              router.push({
                pathname: "/licence",
                params: { type: vehicle.type },
              } as Href)
            }
          />
        ) : null}
        <Button
          label={pending ? t("pleaseWait") : t("book")}
          disabled={pending || !pickupAt || !returnAt}
          onPress={() => {
            setPending(true);
            setError("");
            void createTrip({ vehicleId: id, pickupAt, returnAt })
              .then(async (created) => {
                if (created.order) {
                  try {
                    await payBookingFee(created.order, created.id);
                  } catch (caught: unknown) {
                    setError(
                      caught instanceof ApiError ? caught.message : t("somethingWrong"),
                    );
                  }
                }
                router.replace({
                  pathname: "/bookings/[id]",
                  params: { id: created.id },
                } as Href);
              })
              .catch((caught: unknown) => {
                setError(
                  caught instanceof ApiError ? caught.message : t("somethingWrong"),
                );
              })
              .finally(() => setPending(false));
          }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.mist },
  card: { gap: 12, borderRadius: 24, backgroundColor: colors.white, padding: 16 },
  photo: { height: 200, borderRadius: 16, backgroundColor: colors.line },
  title: { color: colors.navy, fontSize: 32, fontWeight: "700" },
  rate: { color: colors.navy, fontSize: 22, fontWeight: "700" },
  label: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  chip: {
    alignSelf: "flex-start",
    overflow: "hidden",
    borderRadius: 999,
    backgroundColor: colors.blue,
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  body: { color: colors.navy, fontSize: 16, lineHeight: 24 },
  error: { color: colors.danger, fontSize: 16, fontWeight: "700" },
});
