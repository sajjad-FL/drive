import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from "react-native";

/** Dwijo palette: deep navy brand, royal blue actions, soft blue surfaces. */
export const colors = {
  // Same tokens as the website (apps/web/app/globals.css).
  navy: "#101d3a",
  navyDeep: "#09265b",
  blue: "#0755e8",
  blueDark: "#0546c2",
  blueSoft: "#eaf2ff",
  blueLine: "#c9dafb",
  white: "#ffffff",
  muted: "#64748b",
  line: "#e3e8f0",
  canvas: "#ffffff",
  mist: "#f5f8ff",
  /** The active tab on the floating bar. */
  tabOn: "#e9edf3",
  ok: "#15803d",
  okSoft: "#dcfce7",
  star: "#f5a524",
  danger: "#b91c1c",
  dangerSoft: "#fee2e2",
  dangerText: "#fee2e2",
};

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

export const shadow: ViewStyle = {
  shadowColor: "#0b1f4b",
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

/** Scrolling page with the soft blue canvas. */
export function Screen({
  children,
  padded = true,
  footer,
}: {
  children: ReactNode;
  padded?: boolean;
  footer?: ReactNode;
}) {
  return (
    <View style={styles.fill}>
      <ScrollView
        contentContainerStyle={[styles.page, padded ? styles.pagePad : null]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer}
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action} ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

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
    <View style={fill ? styles.notice : styles.block}>
      <View style={styles.noticeCard}>
        <Text style={styles.body}>{text}</Text>
        {action && onAction ? <Button label={action} onPress={onAction} block /> : null}
      </View>
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  tone = "blue",
  block = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "blue" | "navy" | "danger" | "outline" | "soft";
  block?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        block ? styles.buttonBlock : null,
        tone === "navy" ? styles.navy : null,
        tone === "danger" ? styles.danger : null,
        tone === "outline" ? styles.outline : null,
        tone === "soft" ? styles.soft : null,
        pressed ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          tone === "outline" || tone === "soft" ? styles.buttonTextBlue : null,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Pill chip for filters. */
export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : null]}
    >
      <Text style={[styles.chipText, selected ? styles.chipTextOn : null]}>{label}</Text>
    </Pressable>
  );
}

/** Underlined tabs, as on the dealer page. */
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: readonly (readonly [string, string])[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {items.map(([id, label]) => {
        const on = id === value;
        return (
          <Pressable
            key={id || label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(id)}
            style={styles.tab}
          >
            <Text style={[styles.tabText, on ? styles.tabTextOn : null]}>{label}</Text>
            <View style={[styles.tabBar, on ? styles.tabBarOn : null]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Two or more large choices, like Home delivery / Pickup from dealer. */
export function Segment({
  items,
  value,
  onChange,
}: {
  items: readonly { id: string; label: string; glyph: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <View style={styles.segment}>
      {items.map((item) => {
        const on = item.id === value;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(item.id)}
            style={[styles.segmentItem, on ? styles.segmentOn : null]}
          >
            <Text style={[styles.segmentGlyph, on ? styles.segmentTextOn : null]}>
              {item.glyph}
            </Text>
            <Text style={[styles.segmentText, on ? styles.segmentTextOn : null]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tappable row with a chevron. */
export function ListRow({
  title,
  subtitle,
  glyph,
  onPress,
  tone = "navy",
}: {
  title: string;
  subtitle?: string;
  glyph?: string;
  onPress: () => void;
  tone?: "navy" | "danger";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
    >
      {glyph ? (
        <View style={[styles.rowIcon, tone === "danger" ? styles.rowIconDanger : null]}>
          <Text
            style={[styles.rowGlyph, tone === "danger" ? styles.rowGlyphDanger : null]}
          >
            {glyph}
          </Text>
        </View>
      ) : null}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, tone === "danger" ? styles.dangerInk : null]}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.rowSub}>{subtitle}</Text> : null}
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

/** Real rating only. A shop or vehicle with no reviews shows New. */
export function RatingBadge({
  rating,
  count,
  newLabel,
}: {
  rating: number | null;
  count: number;
  newLabel: string;
}) {
  if (count === 0 || rating == null) {
    return (
      <View style={styles.newBadge}>
        <Text style={styles.newBadgeText}>{newLabel}</Text>
      </View>
    );
  }
  return (
    <Text style={styles.rating}>
      <Text style={styles.star}>★ </Text>
      {rating.toFixed(1)}
      <Text style={styles.ratingCount}> ({count})</Text>
    </Text>
  );
}

export function Pill({
  label,
  tone = "blue",
}: {
  label: string;
  tone?: "blue" | "ok" | "danger" | "muted";
}) {
  return (
    <View
      style={[
        styles.pill,
        tone === "ok" ? styles.pillOk : null,
        tone === "danger" ? styles.pillDanger : null,
        tone === "muted" ? styles.pillMuted : null,
      ]}
    >
      <Text
        style={[
          styles.pillText,
          tone === "ok" ? styles.pillTextOk : null,
          tone === "danger" ? styles.pillTextDanger : null,
          tone === "muted" ? styles.pillTextMuted : null,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label?: string }) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}

/** Label on the left, amount on the right. */
export function MoneyRow({
  label,
  detail,
  value,
  strong = false,
}: {
  label: string;
  detail?: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.money}>
      <View style={styles.moneyLabel}>
        <Text style={[styles.moneyText, strong ? styles.moneyStrong : null]}>
          {label}
        </Text>
        {detail ? <Text style={styles.moneyDetail}>{detail}</Text> : null}
      </View>
      <Text style={[styles.moneyValue, strong ? styles.moneyStrong : null]}>{value}</Text>
    </View>
  );
}

export function ErrorText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {text}
    </Text>
  );
}

/** Bottom bar with one primary action, pinned above the home indicator. */
export function ActionBar({ children }: { children: ReactNode }) {
  return <View style={styles.actionBar}>{children}</View>;
}

/** Shared text styles for screens. */
export const type = StyleSheet.create({
  h1: { color: colors.navy, fontSize: 26, fontWeight: "800", lineHeight: 32 },
  h2: { color: colors.navy, fontSize: 20, fontWeight: "800" },
  h3: { color: colors.navy, fontSize: 17, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  price: { color: colors.navy, fontSize: 20, fontWeight: "800" },
  unit: { color: colors.muted, fontSize: 14, fontWeight: "500" },
  link: { color: colors.blue, fontSize: 15, fontWeight: "700" },
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.mist },
  page: { flexGrow: 1, gap: 14, paddingBottom: 32, backgroundColor: colors.mist },
  pagePad: { paddingHorizontal: 16, paddingTop: 16 },
  card: {
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 16,
    ...shadow,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  sectionTitle: { color: colors.navy, fontSize: 18, fontWeight: "800" },
  sectionAction: { color: colors.blue, fontSize: 14, fontWeight: "700" },
  notice: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.mist,
  },
  noticeCard: {
    gap: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    padding: 20,
    ...shadow,
  },
  block: { gap: 12 },
  body: { color: colors.navy, fontSize: 17, lineHeight: 25 },
  button: {
    alignSelf: "flex-start",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.blue,
    paddingHorizontal: 22,
  },
  buttonBlock: { alignSelf: "stretch" },
  navy: { backgroundColor: colors.navy },
  danger: { backgroundColor: colors.danger },
  outline: {
    borderWidth: 1.5,
    borderColor: colors.blue,
    backgroundColor: colors.white,
  },
  soft: { backgroundColor: colors.blueSoft },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  buttonText: { color: colors.white, fontSize: 16, fontWeight: "700" },
  buttonTextBlue: { color: colors.blue },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
  },
  chipOn: { backgroundColor: colors.blue, borderColor: colors.blue },
  chipText: {
    color: colors.navy,
    fontSize: 14,
    fontWeight: "600",
    textTransform: "capitalize",
  },
  chipTextOn: { color: colors.white },
  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: colors.white,
  },
  tab: { flex: 1, alignItems: "center", paddingTop: 14, minHeight: 48 },
  tabText: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  tabTextOn: { color: colors.blue, fontWeight: "800" },
  tabBar: {
    alignSelf: "stretch",
    height: 3,
    marginTop: 11,
    marginHorizontal: 18,
    borderRadius: 2,
  },
  tabBarOn: { backgroundColor: colors.blue },
  segment: { flexDirection: "row", gap: 10 },
  segmentItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    minHeight: 72,
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 10,
  },
  segmentOn: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  segmentGlyph: { color: colors.muted, fontSize: 20 },
  segmentText: {
    color: colors.navy,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  segmentTextOn: { color: colors.blue, fontWeight: "800" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingVertical: 10,
  },
  rowPressed: { opacity: 0.7 },
  rowIcon: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.blueSoft,
  },
  rowIconDanger: { backgroundColor: colors.dangerSoft },
  rowGlyph: { color: colors.blue, fontSize: 17, fontWeight: "700" },
  rowGlyphDanger: { color: colors.danger },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  rowSub: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  dangerInk: { color: colors.danger },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300" },
  newBadge: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  newBadgeText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  rating: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  star: { color: colors.star },
  ratingCount: { color: colors.muted, fontWeight: "500" },
  pill: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillOk: { backgroundColor: colors.okSoft },
  pillDanger: { backgroundColor: colors.dangerSoft },
  pillMuted: { backgroundColor: colors.mist },
  pillText: { color: colors.blue, fontSize: 12, fontWeight: "800" },
  pillTextOk: { color: colors.ok },
  pillTextDanger: { color: colors.danger },
  pillTextMuted: { color: colors.muted },
  field: { gap: 6, flex: 1 },
  fieldLabel: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  input: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    color: colors.navy,
    fontSize: 16,
  },
  money: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 6,
  },
  moneyLabel: { flex: 1, gap: 2 },
  moneyText: { color: colors.navy, fontSize: 15 },
  moneyDetail: { color: colors.muted, fontSize: 12, lineHeight: 16 },
  moneyValue: { color: colors.navy, fontSize: 15, fontWeight: "700" },
  moneyStrong: { fontSize: 17, fontWeight: "800" },
  error: { color: colors.danger, fontSize: 15, fontWeight: "700" },
  actionBar: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
});
