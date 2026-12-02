import { formatPaise } from "@drivekhom/shared";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { fill, t } from "@/i18n";
import { colors, radius, RatingBadge, shadow } from "@/ui";

/** Vehicle card used on results and the dealer page: photo, name, price, chevron. */
export function VehicleRow({
  brand,
  model,
  type,
  photoUrl,
  pricePerDayPaise,
  rating,
  reviewCount,
  meta,
  onPress,
}: {
  brand: string;
  model: string;
  type: string;
  photoUrl: string;
  pricePerDayPaise: number;
  rating: number | null;
  reviewCount: number;
  meta?: string;
  onPress: () => void;
}) {
  const kind = type === "scooter" ? t("scooty") : type === "bike" ? t("bike") : t("car");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${brand} ${model}, ${fill(t("dayRate"), { price: formatPaise(pricePerDayPaise) })}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      {photoUrl ? (
        <Image
          source={{ uri: photoUrl }}
          style={styles.thumb}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.thumb, styles.noPhoto]}>
          <Text style={styles.noPhotoText}>{t("noPhoto")}</Text>
        </View>
      )}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {brand} {model}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.kind}>{kind}</Text>
          <RatingBadge rating={rating} count={reviewCount} newLabel={t("newListing")} />
        </View>
        <Text style={styles.price}>
          {formatPaise(pricePerDayPaise)}
          <Text style={styles.unit}> / {t("day")}</Text>
        </Text>
        {meta ? (
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 10,
    ...shadow,
  },
  pressed: { opacity: 0.85 },
  thumb: {
    width: 104,
    height: 80,
    borderRadius: radius.md,
    backgroundColor: colors.mist,
  },
  noPhoto: { alignItems: "center", justifyContent: "center" },
  noPhotoText: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  body: { flex: 1, gap: 3 },
  title: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  kind: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  price: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  unit: { color: colors.muted, fontSize: 12, fontWeight: "500" },
  meta: { color: colors.muted, fontSize: 12 },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300", paddingRight: 4 },
});
