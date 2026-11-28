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
  field: { gap: 4 },
  label: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
});

export const page = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.canvas },
  title: { color: colors.navy, fontSize: 28, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 16, lineHeight: 24 },
  error: { color: colors.danger, fontSize: 16, fontWeight: "700" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
