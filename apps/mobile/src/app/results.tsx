import { useEffect, useMemo, useState } from "react";
import { kolkataLabel } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { searchVehicles, type Hit } from "@/customer/data";
import { FleetMap } from "@/customer/fleet-map";
import { VehicleRow } from "@/customer/vehicle-row";
import { fill, t } from "@/i18n";
import { Button, colors, Notice, radius, Screen } from "@/ui";

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default function ResultsScreen() {
  const params = useLocalSearchParams<{
    pickupAt: string;
    returnAt: string;
    type?: string;
    latitude?: string;
    longitude?: string;
    locality?: string;
    q?: string;
  }>();
  const pickupAt = one(params.pickupAt);
  const returnAt = one(params.returnAt);
  const type = one(params.type);
  const latitude = one(params.latitude);
  const longitude = one(params.longitude);
  const locality = one(params.locality);
  const query = one(params.q).trim().toLowerCase();
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [error, setError] = useState("");
  const [mapOpen, setMapOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void searchVehicles({
      pickupAt,
      returnAt,
      type: type || undefined,
      latitude: latitude ? Number(latitude) : undefined,
      longitude: longitude ? Number(longitude) : undefined,
      locality: locality || undefined,
    })
      .then((rows) => {
        if (!cancelled) setHits(rows);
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
  }, [latitude, locality, longitude, pickupAt, returnAt, type]);

  const points = useMemo(
    () =>
      (hits ?? []).map((hit) => ({
        id: hit.id,
        latitude: hit.pickup.latitude,
        longitude: hit.pickup.longitude,
      })),
    [hits],
  );
  if (error) return <Notice text={error} />;
  if (!hits) return <Notice text={t("loading")} />;
  const shown = query
    ? hits.filter((hit) =>
        `${hit.brand} ${hit.model} ${hit.partner.shopName}`.toLowerCase().includes(query),
      )
    : hits;
  if (shown.length === 0) return <Notice text={t("noVehicles")} />;

  return (
    <Screen>
      <View style={styles.summary}>
        <View style={styles.summaryText}>
          <Text style={styles.summaryLabel}>{t("yourTrip")}</Text>
          <Text style={styles.summaryValue}>
            {kolkataLabel(pickupAt)} – {kolkataLabel(returnAt)}
          </Text>
          <Text style={styles.summaryCount}>
            {fill(t("vehiclesFound"), { count: String(shown.length) })}
            {locality ? ` · ${locality}` : ""}
          </Text>
        </View>
      </View>
      <Button
        label={mapOpen ? t("hideMap") : t("showMap")}
        tone="soft"
        block
        onPress={() => setMapOpen((open) => !open)}
      />
      {mapOpen ? <FleetMap points={points} /> : null}
      {shown.map((hit) => (
        <VehicleRow
          key={hit.id}
          brand={hit.brand}
          model={hit.model}
          type={hit.type}
          photoUrl={hit.photoUrl}
          pricePerDayPaise={hit.pricePerDayPaise}
          rating={hit.rating}
          reviewCount={hit.reviewCount}
          meta={
            hit.distanceKm == null
              ? hit.partner.shopName
              : `${hit.partner.shopName} · ${fill(t("km"), { km: String(hit.distanceKm) })}`
          }
          onPress={() =>
            router.push({
              pathname: "/vehicles/[id]",
              params: { id: hit.id, pickupAt, returnAt },
            } as Href)
          }
        />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: "row",
    borderRadius: radius.lg,
    backgroundColor: colors.navy,
    padding: 16,
  },
  summaryText: { flex: 1, gap: 2 },
  summaryLabel: { color: "#9db9f5", fontSize: 12, fontWeight: "800", letterSpacing: 0.8 },
  summaryValue: { color: colors.white, fontSize: 16, fontWeight: "800" },
  summaryCount: { color: "#d4e0fb", fontSize: 13 },
});
