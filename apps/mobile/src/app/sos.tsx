import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { t } from "@/i18n";
import { colors } from "@/ui";

const LINES = [
  { number: "112", label: t("emergency") },
  { number: "108", label: t("ambulance") },
] as const;

export default function SosScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.kicker}>{t("sosHelp")}</Text>
      <Text style={styles.title}>{t("sos")}</Text>
      <Text style={styles.body}>{t("sosBody")}</Text>
      {LINES.map((line) => (
        <Pressable
          key={line.number}
          accessibilityRole="link"
          accessibilityLabel={`${line.label}, call ${line.number}`}
          onPress={() => {
            void Linking.openURL(`tel:${line.number}`);
          }}
          style={styles.card}
        >
          <Text style={styles.label}>{line.label}</Text>
          <Text style={styles.number}>{line.number}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 32,
    backgroundColor: colors.canvas,
  },
  kicker: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.navy,
    fontSize: 40,
    fontWeight: "700",
  },
  body: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 26,
    maxWidth: 420,
  },
  card: {
    marginTop: 8,
    borderRadius: 16,
    backgroundColor: colors.danger,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  label: {
    color: colors.dangerText,
    fontSize: 16,
    fontWeight: "600",
  },
  number: {
    color: colors.white,
    fontSize: 48,
    fontWeight: "700",
  },
});
