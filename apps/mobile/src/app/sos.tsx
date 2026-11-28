import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "@/i18n";
import { colors, radius, Screen } from "@/ui";

const LINES = [
  { number: "112", label: t("emergency") },
  { number: "108", label: t("ambulance") },
] as const;

export default function SosScreen() {
  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>SOS</Text>
        </View>
        <Text style={styles.kicker}>{t("sosHelp")}</Text>
        <Text style={styles.body}>{t("sosBody")}</Text>
      </View>
      {LINES.map((line) => (
        <Pressable
          key={line.number}
          accessibilityRole="link"
          accessibilityLabel={`${line.label}, call ${line.number}`}
          onPress={() => {
            void Linking.openURL(`tel:${line.number}`);
          }}
          style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
        >
          <View>
            <Text style={styles.label}>{line.label}</Text>
            <Text style={styles.number}>{line.number}</Text>
          </View>
          <Text style={styles.call}>{t("call")} ›</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 10, paddingVertical: 12 },
  badge: {
    width: 88,
    height: 88,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 44,
    backgroundColor: colors.danger,
    borderWidth: 8,
    borderColor: colors.dangerSoft,
  },
  badgeText: { color: colors.white, fontSize: 22, fontWeight: "900" },
  kicker: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  body: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    maxWidth: 360,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.lg,
    backgroundColor: colors.danger,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  pressed: { opacity: 0.85 },
  label: { color: colors.dangerText, fontSize: 15, fontWeight: "600" },
  number: { color: colors.white, fontSize: 44, fontWeight: "900" },
  call: { color: colors.white, fontSize: 17, fontWeight: "800" },
});
