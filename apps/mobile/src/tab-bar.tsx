import type { ReactNode } from "react";
import { type Href, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { t } from "@/i18n";
import { colors } from "@/ui";

export type TabId = "home" | "bookings" | "profile";

const TABS: readonly { id: TabId; label: () => string; glyph: string }[] = [
  { id: "home", label: () => t("tabHome"), glyph: "⌂" },
  { id: "bookings", label: () => t("bookings"), glyph: "▤" },
  { id: "profile", label: () => t("tabProfile"), glyph: "◉" },
];

const signInListeners = new Set<() => void>();

export function onSignInAsked(listener: () => void): () => void {
  signInListeners.add(listener);
  return () => {
    signInListeners.delete(listener);
  };
}

/** Go back to Home and open the sign-in form there. */
export function askSignIn(): void {
  if (router.canDismiss()) router.dismissAll();
  for (const listener of signInListeners) listener();
}

function go(from: TabId, to: TabId) {
  if (from === to) return;
  if (to === "home") {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/" as Href);
    return;
  }
  const path = (to === "bookings" ? "/bookings" : "/profile") as Href;
  // Home stays at the root of the stack; the other tabs swap with each other.
  if (from === "home") router.push(path);
  else router.replace(path);
}

/** Screen body with the Home · Bookings · Profile bar underneath. */
export function TabShell({ active, children }: { active: TabId; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill}>
      <View style={styles.fill}>{children}</View>
      <View
        accessibilityRole="tablist"
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
      >
        {TABS.map((tab) => {
          const on = tab.id === active;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={tab.label()}
              onPress={() => go(active, tab.id)}
              style={styles.tab}
            >
              <Text style={[styles.glyph, on ? styles.on : null]}>{tab.glyph}</Text>
              <Text style={[styles.label, on ? styles.on : null]}>{tab.label()}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.mist },
  bar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 48, justifyContent: "center" },
  glyph: { color: colors.muted, fontSize: 20, lineHeight: 24 },
  label: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  on: { color: colors.blue, fontWeight: "800" },
});
