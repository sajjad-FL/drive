import { useEffect, useState } from "react";
import { CARS_ENABLED } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import {
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art } from "@/art";
import { ApiError } from "@/auth/api";
import { loadShop, openNow, type Shop } from "@/customer/data";
import { openCall, openDirections, openWhatsApp } from "@/customer/device";
import { VehicleRow } from "@/customer/vehicle-row";
import { fill, t } from "@/i18n";
import { Button, colors, Notice, radius, Tabs } from "@/ui";

const ORDER = ["car", "bike", "scooter"] as const;

export default function PartnerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const shopId = Array.isArray(id) ? id[0] : id;
  const insets = useSafeAreaInsets();
  const [shop, setShop] = useState<Shop | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string | null>(null);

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
  const hours = place ? openNow(place.openingHours) : null;

  const kinds = ORDER.filter((kind) => CARS_ENABLED || kind !== "car");
  const tabs = kinds.map(
    (kind) =>
      [
        kind,
        kind === "car" ? t("cars") : kind === "bike" ? t("bikes") : t("scooters"),
      ] as const,
  );
  // Open on the first type this shop actually has.
  const kind =
    picked ??
    kinds.find((type) => shop.vehicles.some((v) => v.type === type)) ??
    kinds[0];
  const vehicles = shop.vehicles.filter((vehicle) => vehicle.type === kind);

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace("/" as Href);
  }

  return (
    <ScrollView style={styles.fill} contentContainerStyle={styles.page}>
      <View style={styles.banner}>
        <Image
          source={banner ? { uri: banner } : art.roadPhoto}
          style={styles.bannerImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("back")}
          onPress={back}
          style={[styles.round, { top: insets.top + 10, left: 14 }]}
        >
          <Text style={styles.roundText}>‹</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("share")}
          onPress={() => {
            void Share.share({
              message: fill(t("shareShop"), {
                shop: shop.shopName,
                place: place?.address ?? t("townName"),
              }),
            });
          }}
          style={[styles.round, { top: insets.top + 10, right: 14 }]}
        >
          <Text style={styles.shareText}>⇪</Text>
        </Pressable>
      </View>

      <View style={styles.info}>
        <Text accessibilityRole="header" style={styles.title}>
          {shop.shopName}
        </Text>
        {shop.reviewCount > 0 && shop.rating != null ? (
          <Text style={styles.meta}>
            <Text style={styles.star}>★ </Text>
            {shop.rating.toFixed(1)}{" "}
            {shop.reviewCount === 1
              ? t("oneReview")
              : fill(t("reviewsCount"), { count: String(shop.reviewCount) })}
          </Text>
        ) : (
          <View style={styles.newBadge}>
            <Text style={styles.newBadgeText}>{t("newListing")}</Text>
          </View>
        )}
        {hours ? (
          <Text style={styles.meta}>
            <Text style={hours.open ? styles.open : styles.closed}>
              {hours.open ? t("openLabel") : t("closedLabel")}
            </Text>
            {hours.text ? ` · ${hours.text}` : ""}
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
        <View style={styles.tabs}>
          <Tabs items={tabs} value={kind} onChange={setPicked} />
        </View>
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
  fill: { flex: 1, backgroundColor: colors.white },
  page: { flexGrow: 1, paddingBottom: 32, backgroundColor: colors.mist },
  banner: { height: 240, overflow: "hidden", backgroundColor: colors.navy },
  bannerImage: { ...StyleSheet.absoluteFill },
  round: {
    position: "absolute",
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
  },
  roundText: { color: colors.navy, fontSize: 26, fontWeight: "700", lineHeight: 30 },
  shareText: { color: colors.navy, fontSize: 18, fontWeight: "700" },
  info: {
    gap: 6,
    marginTop: -22,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.white,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  title: { color: colors.navy, fontSize: 24, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 14 },
  star: { color: colors.star },
  open: { color: colors.ok, fontWeight: "700" },
  closed: { color: colors.danger, fontWeight: "700" },
  newBadge: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  newBadgeText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  actions: { flexDirection: "row", gap: 8, marginTop: 6 },
  action: { flex: 1 },
  tabs: { marginHorizontal: -18, marginTop: 6 },
  list: { gap: 10, paddingHorizontal: 12, paddingTop: 12 },
  empty: { color: colors.muted, fontSize: 15, paddingVertical: 12, textAlign: "center" },
});
