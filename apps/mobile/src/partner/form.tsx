import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "@/ui";

export function Field({
  label,
  value,
  onChange,
  keyboard = "default",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboard?: "default" | "number-pad" | "decimal-pad";
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboard}
        autoCapitalize="none"
        placeholderTextColor={colors.muted}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    color: colors.navy,
    fontSize: 16,
  },
});

/** Shared layout for the partner screens. */
export const page = StyleSheet.create({
  page: {
    flexGrow: 1,
    gap: 14,
    padding: 16,
    paddingBottom: 32,
    backgroundColor: colors.mist,
  },
  title: { color: colors.navy, fontSize: 22, fontWeight: "900" },
  body: { color: colors.navy, fontSize: 15, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 15, fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
