import { useEffect, useState, type ReactNode } from "react";
import { type Href, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSessionUser } from "@/auth/session";
import { loadTrips } from "@/customer/data";
import { t } from "@/i18n";
import { colors } from "@/ui";

export type TabId = "home" | "bookings" | "profile";

const TABS: readonly { id: TabId; label: () => string; glyph: string }[] = [
  { id: "home", label: () => t("tabHome"), glyph: "⌂" },
  { id: "bookings", label: () => t("tabTrips"), glyph: "▤" },
  { id: "profile", label: () => t("tabProfile"), glyph: "◉" },
];

/** Room to leave under a tab screen's content so the floating bar covers nothing. */
export const TAB_BAR_SPACE = 96;

const DAY_MS = 24 * 60 * 60 * 1000;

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

/** A trip is on now, or a pickup is due within a day: the Trips tab gets a red dot. */
function useTripDot(): boolean {
  const [dot, setDot] = useState(false);
  const signedIn = Boolean(getSessionUser());
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    void loadTrips()
      .then((rows) => {
        if (cancelled) return;
        const now = Date.now();
        setDot(
          rows.some(
            (row) =>
              row.status === "ON_TRIP" ||
              (row.status === "CONFIRMED" && Date.parse(row.pickupAt) - now < DAY_MS),
          ),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [signedIn]);
  return signedIn && dot;
}

/**
 * Screen body with Home · Trips · Profile in a floating, frosted pill, the same as the
 * website's phone tab bar. Content scrolls under it: leave TAB_BAR_SPACE at the bottom.
 */
export function TabShell({ active, children }: { active: TabId; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const dot = useTripDot();
  return (
    <View style={styles.fill}>
      <View style={styles.fill}>{children}</View>
      <View
        pointerEvents="box-none"
        style={[styles.dock, { bottom: Math.max(insets.bottom, 0) + 12 }]}
      >
        <View accessibilityRole="tablist" style={styles.pill}>
          {TABS.map((tab) => {
            const on = tab.id === active;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                accessibilityLabel={tab.label()}
                onPress={() => go(active, tab.id)}
                style={({ pressed }) => [
                  styles.tab,
                  on ? styles.tabOn : null,
                  pressed && !on ? styles.tabPressed : null,
                ]}
              >
                <View>
                  <Text style={[styles.glyph, on ? styles.on : null]}>{tab.glyph}</Text>
                  {tab.id === "bookings" && dot ? (
                    <View style={[styles.dot, on ? styles.dotOn : null]} />
                  ) : null}
                </View>
                {on ? <Text style={styles.label}>{tab.label()}</Text> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.mist },
  dock: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  pill: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.6)",
    // No blur module in the app yet, so the glass is a bright, see-through white.
    backgroundColor: "rgba(255,255,255,0.88)",
    padding: 4,
    shadowColor: "#09265b",
    shadowOpacity: 0.3,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  tab: {
    height: 52,
    minWidth: 60,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 20,
  },
  tabOn: { backgroundColor: colors.tabOn },
  tabPressed: { backgroundColor: colors.mist },
  glyph: { color: colors.muted, fontSize: 24, lineHeight: 28 },
  on: { color: colors.navy },
  label: { color: colors.navy, fontSize: 15, fontWeight: "700" },
  dot: {
    position: "absolute",
    top: 0,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: "#ef4444",
  },
  dotOn: { borderColor: colors.tabOn },
});
