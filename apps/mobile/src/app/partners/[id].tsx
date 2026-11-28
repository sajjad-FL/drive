import { useEffect, useState } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { art } from "@/art";
import { ApiError } from "@/auth/api";
import { loadShop, type Shop } from "@/customer/data";
import { openCall, openDirections, openWhatsApp } from "@/customer/device";
import { VehicleRow } from "@/customer/vehicle-row";
import { t } from "@/i18n";
import { Button, colors, Notice, radius, RatingBadge, shadow, Tabs } from "@/ui";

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
  const banner = shop.vehicles.find((vehicle) => vehicle.photoUrl)?.photoUrl ?? "";

  const kinds: (readonly [string, string])[] = [
    ["", t("anyType")],
    ["bike", t("bikes")],
    ["scooter", t("scooters")],
    ...(CARS_ENABLED ? [["car", t("cars")] as const] : []),
  ];
  const vehicles = kind
    ? shop.vehicles.filter((vehicle) => vehicle.type === kind)
    : shop.vehicles;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.banner}>
        <Image
          source={banner ? { uri: banner } : art.roadScene}
          style={styles.bannerImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.bannerShade} />
        <Text style={styles.bannerInitial}>{shop.shopName.slice(0, 1)}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.kicker}>{t("verifiedDealer")}</Text>
        <Text style={styles.title}>{shop.shopName}</Text>
        <RatingBadge
          rating={shop.rating}
          count={shop.reviewCount}
          newLabel={t("newListing")}
        />
        {place ? (
          <Text style={styles.address} numberOfLines={2}>
            {place.name} · {place.address}
          </Text>
        ) : null}
        <View style={styles.actions}>
          {place ? (
            <View style={styles.action}>
              <Button
                label={t("directions")}
                tone="soft"
                block
                onPress={() => openDirections(place.latitude, place.longitude)}
              />
            </View>
          ) : null}
          {shop.phone ? (
            <>
              <View style={styles.action}>
                <Button
                  label={t("call")}
                  tone="soft"
                  block
                  onPress={() => openCall(shop.phone)}
                />
              </View>
              <View style={styles.action}>
                <Button
                  label={t("whatsApp")}
                  tone="soft"
                  block
                  onPress={() => openWhatsApp(shop.phone)}
                />
              </View>
            </>
          ) : null}
        </View>
      </View>
      <View style={styles.tabsWrap}>
        <Tabs items={kinds} value={kind} onChange={setKind} />
      </View>
      <View style={styles.list}>
        {vehicles.length === 0 ? (
          <Text style={styles.empty}>{t("noneOfType")}</Text>
        ) : null}
        {vehicles.map((vehicle) => (
          <VehicleRow
            key={vehicle.id}
            brand={vehicle.brand}
            model={vehicle.model}
            type={vehicle.type}
            photoUrl={vehicle.photoUrl}
            pricePerDayPaise={vehicle.pricePerDayPaise}
            rating={vehicle.rating}
            reviewCount={vehicle.reviewCount}
            onPress={() =>
              router.push({
                pathname: "/vehicles/[id]",
                params: { id: vehicle.id },
              } as Href)
            }
          />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingBottom: 32, backgroundColor: colors.mist },
  banner: {
    height: 180,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.navy,
  },
  bannerImage: { ...StyleSheet.absoluteFill },
  bannerShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(11, 31, 75, 0.35)",
  },
  bannerInitial: {
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: 56,
    fontWeight: "900",
  },
  info: {
    gap: 6,
    marginTop: -24,
    marginHorizontal: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    padding: 16,
    ...shadow,
  },
  kicker: { color: colors.ok, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  title: { color: colors.navy, fontSize: 24, fontWeight: "900" },
  address: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  action: { flex: 1 },
  tabsWrap: { marginTop: 14 },
  list: { gap: 10, paddingHorizontal: 16, paddingTop: 14 },
  empty: { color: colors.muted, fontSize: 15, paddingVertical: 12 },
});
