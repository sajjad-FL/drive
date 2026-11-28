import { Pressable, StyleSheet, Text, View } from "react-native";

export const colors = {
  navy: "#0f172a",
  blue: "#5b3df5",
  white: "#ffffff",
  muted: "#64748b",
  line: "#e7e9f0",
  canvas: "#ffffff",
  mist: "#f4f6fa",
  ok: "#066b3f",
  danger: "#991b1b",
  dangerText: "#fee2e2",
};

export function Notice({
  text,
  action,
  onAction,
  fill = true,
}: {
  text: string;
  action?: string;
  onAction?: () => void;
  fill?: boolean;
}) {
  return (
    <View style={fill ? styles.screen : styles.block}>
      <Text style={styles.body}>{text}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.button}>
          <Text style={styles.buttonText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  tone = "blue",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "blue" | "navy" | "danger";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        tone === "navy" ? styles.navy : null,
        tone === "danger" ? styles.danger : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 32,
    backgroundColor: colors.canvas,
  },
  block: {
    gap: 12,
  },
  body: {
    color: colors.navy,
    fontSize: 18,
    lineHeight: 26,
  },
  button: {
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 56,
    borderRadius: 10,
    backgroundColor: colors.blue,
    paddingHorizontal: 22,
  },
  navy: {
    backgroundColor: colors.navy,
  },
  danger: {
    backgroundColor: colors.danger,
  },
  disabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: "700",
  },
});
