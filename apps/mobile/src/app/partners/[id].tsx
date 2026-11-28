import { useEffect, useState } from "react";
import { CARS_ENABLED, formatPaise } from "@drivekhom/shared";
import { type Href, Link, useLocalSearchParams } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { loadShop, type Shop } from "@/customer/data";
import { openCall, openDirections, openWhatsApp } from "@/customer/device";
import { fill, t } from "@/i18n";
import { Button, colors, Notice } from "@/ui";

export default function PartnerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = Array.isArray(id) ? id[0] : id;
  const [shop, setShop] = useState<Shop | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState("");

  useEffect(() => {
    if (!shopId) return;
    let cancelled = false;
    void loadShop(shopId)
      .then((next) => {
        if (!cancelled) setShop(next);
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
  }, [shopId]);

  if (error) return <Notice text={error} />;
  if (!shop) return <Notice text={t("loading")} />;
  const place = shop.pickups[0];

  const kinds = [
    ["", t("anyType")],
    ["bike", t("bikes")],
    ["scooter", t("scooters")],
    ...(CARS_ENABLED ? [["car", "Cars"]] : []),
  ];
  const vehicles = kind
    ? shop.vehicles.filter((vehicle) => vehicle.type === kind)
    : shop.vehicles;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>{t("dealer")}</Text>
        <Text style={styles.title}>{shop.shopName}</Text>
        <Text style={styles.body}>
          {shop.reviewCount === 0 || shop.rating == null
            ? t("newListing")
            : String(shop.rating)}
        </Text>
      </View>
      <View style={styles.tabs}>
        {kinds.map(([id, label]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected: kind === id }}
            onPress={() => setKind(id ?? "")}
            style={[styles.tab, kind === id ? styles.tabOn : null]}
          >
            <Text style={[styles.tabText, kind === id ? styles.tabTextOn : null]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      {place ? (
        <Button
          label={t("directions")}
          tone="navy"
          onPress={() => openDirections(place.latitude, place.longitude)}
        />
      ) : null}
      {shop.phone ? (
        <>
          <Button label={t("call")} tone="navy" onPress={() => openCall(shop.phone)} />
          <Button
            label={t("whatsApp")}
            tone="navy"
            onPress={() => openWhatsApp(shop.phone)}
          />
        </>
      ) : null}
      {vehicles.map((vehicle) => (
        <Link
          key={vehicle.id}
          href={{ pathname: "/vehicles/[id]", params: { id: vehicle.id } } as Href}
          asChild
        >
          <Pressable accessibilityRole="link" style={styles.card}>
            {vehicle.photoUrl ? (
              <Image
                source={{ uri: vehicle.photoUrl }}
                style={styles.thumb}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <View style={styles.thumb} />
            )}
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>
                {vehicle.brand} {vehicle.model}
              </Text>
              <Text style={styles.price}>
                {fill(t("dayRate"), { price: formatPaise(vehicle.pricePerDayPaise) })}
              </Text>
            </View>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.mist },
  hero: {
    gap: 4,
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 16,
  },
  kicker: {
    color: colors.blue,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  title: { color: colors.navy, fontSize: 32, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 16 },
  tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tab: {
    minHeight: 48,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.navy,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
  },
  tabOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  tabText: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  tabTextOn: { color: colors.white },
  card: {
    flexDirection: "row",
    gap: 12,
    borderRadius: 16,
    backgroundColor: colors.white,
    padding: 12,
  },
  thumb: { width: 84, height: 72, borderRadius: 12, backgroundColor: colors.line },
  cardBody: { flex: 1, justifyContent: "center", gap: 4 },
  cardTitle: { color: colors.navy, fontSize: 18, fontWeight: "700" },
  price: { color: colors.navy, fontSize: 16, fontWeight: "700" },
});
