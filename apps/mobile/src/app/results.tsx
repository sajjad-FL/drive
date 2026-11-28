import { useEffect, useMemo, useState } from "react";
import { formatPaise, kolkataLabel } from "@drivekhom/shared";
import { type Href, Link, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { ApiError } from "@/auth/api";
import { searchVehicles, type Hit } from "@/customer/data";
import { FleetMap } from "@/customer/fleet-map";
import { fill, t } from "@/i18n";
import { Button, colors, Notice } from "@/ui";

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
  }>();
  const pickupAt = one(params.pickupAt);
  const returnAt = one(params.returnAt);
  const type = one(params.type);
  const latitude = one(params.latitude);
  const longitude = one(params.longitude);
  const locality = one(params.locality);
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
  if (hits.length === 0) return <Notice text={t("noVehicles")} />;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.meta}>
        {kolkataLabel(pickupAt)} – {kolkataLabel(returnAt)}
      </Text>
      <Button
        label={mapOpen ? t("hideMap") : t("showMap")}
        tone="navy"
        onPress={() => setMapOpen((open) => !open)}
      />
      {mapOpen ? <FleetMap points={points} /> : null}
      {hits.map((hit) => (
        <Link
          key={hit.id}
          href={
            {
              pathname: "/vehicles/[id]",
              params: { id: hit.id, pickupAt, returnAt },
            } as Href
          }
          asChild
        >
          <Pressable accessibilityRole="link" style={styles.card}>
            <Text style={styles.title}>
              {hit.brand} {hit.model}
            </Text>
            <Text style={styles.body}>{hit.partner.shopName}</Text>
            <Text style={styles.body}>
              {hit.distanceKm == null
                ? ""
                : `${fill(t("km"), { km: String(hit.distanceKm) })} · `}
              {fill(t("aDay"), { price: formatPaise(hit.pricePerDayPaise) })}
              {hit.reviewCount === 0 || hit.rating == null
                ? ` · ${t("newListing")}`
                : ` · ${hit.rating}`}
            </Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.mist },
  meta: { color: colors.muted, fontSize: 16 },
  card: {
    gap: 4,
    borderRadius: 16,
    backgroundColor: colors.white,
    padding: 16,
  },
  title: { color: colors.navy, fontSize: 20, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 16 },
});
