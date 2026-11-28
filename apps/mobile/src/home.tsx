import { useEffect, useState } from "react";
import {
  kolkataDay,
  kolkataIso,
  CARS_ENABLED,
  type SessionUser,
} from "@drivekhom/shared";
import { type Href, Link, router } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art, ratio } from "@/art";
import { signOut } from "@/auth/api";
import { searchVehicles, type Hit } from "@/customer/data";
import { SearchForm } from "@/customer/search-form";
import { fill, t } from "@/i18n";
import { ShopDesk } from "@/partner/shop";
import { PushPrompt } from "@/push";
import { Button, Card, colors, ListRow, radius, SectionHeader, shadow, type } from "@/ui";

/** Logo and town, shown at the top of Home. */
export function AppHeader({ subtitle }: { subtitle?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.brand}>
        <View style={styles.logoMark}>
          <Text style={styles.logoGlyph}>◢</Text>
        </View>
        <View>
          <Text style={styles.logoText}>
            Drive<Text style={styles.logoAccent}>Khom</Text>
          </Text>
          <Text style={styles.logoTag}>{subtitle ?? t("tagline")}</Text>
        </View>
      </View>
      <View style={styles.town} accessibilityLabel={t("townLabel")}>
        <Text style={styles.townPin}>⌖</Text>
        <Text style={styles.townText}>{t("townName")}</Text>
      </View>
    </View>
  );
}

export function SignedIn({
  user,
  onSignedOut,
}: {
  user: SessionUser;
  onSignedOut: () => void;
}) {
  return (
    <View style={styles.fill}>
      <AppHeader subtitle={user.role === "partner" ? t("partnerMode") : t("adminMode")} />
      <ScrollView contentContainerStyle={styles.screen}>
        <View style={styles.deskHero}>
          <Text style={styles.heroKicker}>{t("town")}</Text>
          <Text style={styles.heroTitle}>
            {user.role === "partner" ? t("partnerHeadline") : t("adminHeadline")}
          </Text>
          <Text style={styles.heroBody}>
            {user.role === "partner" ? t("partnerIntro") : t("adminIntro")}
          </Text>
        </View>
        <PushPrompt />
        {user.role === "partner" ? <ShopDesk /> : null}
        <Card>
          <ListRow
            glyph="!"
            tone="danger"
            title={t("sosLink")}
            onPress={() => router.push("/sos" as Href)}
          />
          <ListRow
            glyph="⌖"
            title={t("map")}
            onPress={() => router.push("/map" as Href)}
          />
          {user.role === "admin" ? null : (
            <ListRow
              glyph="×"
              title={t("deleteAccount")}
              onPress={() => router.push("/delete-account" as Href)}
            />
          )}
        </Card>
        <Button
          label={t("signOut")}
          tone="outline"
          block
          onPress={() => {
            void signOut().then(onSignedOut);
          }}
        />
      </ScrollView>
    </View>
  );
}

export function CustomerHome({
  user,
  onSignIn,
}: {
  user: SessionUser | null;
  onSignIn?: () => void;
}) {
  return (
    <View style={styles.fill}>
      <AppHeader />
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Image
            source={art.roadScene}
            style={styles.heroScene}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
          {FADE.map((opacity, index) => (
            <View
              key={opacity}
              style={[
                styles.heroFade,
                { bottom: 150 - (index + 1) * FADE_BAND, opacity },
              ]}
            />
          ))}
          <Image
            source={art.scooterBlue}
            style={styles.heroScooter}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
          <Text style={styles.heroKicker}>{t("town")}</Text>
          <Text style={styles.heroTitle}>{t("heroTitle")}</Text>
          <Text style={styles.heroBody}>
            {fill(t("heroBody"), {
              kinds: CARS_ENABLED ? "scooty, bike or car" : "scooty or bike",
            })}
          </Text>
        </View>
        <View style={styles.searchCard}>
          <SearchForm />
        </View>
        {user ? <PushPrompt /> : null}
        <TopDealers />
        <HowItWorks />
        {user ? null : (
          <Card style={styles.signInCard}>
            <Text style={type.h3}>{t("signInTitle")}</Text>
            <Text style={type.muted}>{t("signInBody")}</Text>
            <Button label={t("signIn")} block onPress={() => onSignIn?.()} />
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

type DealerCard = {
  id: string;
  shopName: string;
  count: number;
  photoUrl: string;
  reviewed: boolean;
};

function tomorrowWindow(): { pickupAt: string; returnAt: string } | null {
  const day = kolkataDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const pickupAt = kolkataIso(`${day}T09:00`);
  const returnAt = kolkataIso(`${day}T18:00`);
  return pickupAt && returnAt ? { pickupAt, returnAt } : null;
}

function TopDealers() {
  const [rows, setRows] = useState<DealerCard[] | "loading" | "down">("loading");

  useEffect(() => {
    const window = tomorrowWindow();
    if (!window) return;
    let cancelled = false;
    void searchVehicles({ ...window, locality: "Kokrajhar" })
      .then((hits) => {
        if (!cancelled) setRows(groupDealers(hits));
      })
      .catch(() => {
        if (!cancelled) setRows("down");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const seeAll = () => {
    const window = tomorrowWindow();
    if (!window) return;
    router.push({
      pathname: "/results",
      params: { ...window, locality: "Kokrajhar", type: "", latitude: "", longitude: "" },
    } as Href);
  };

  return (
    <View style={styles.section}>
      <SectionHeader
        title={t("topDealers")}
        action={Array.isArray(rows) && rows.length > 0 ? t("seeAll") : undefined}
        onAction={seeAll}
      />
      {rows === "loading" ? <Text style={type.muted}>{t("loading")}</Text> : null}
      {rows === "down" ? <Text style={type.muted}>{t("dealersDown")}</Text> : null}
      {Array.isArray(rows) && rows.length === 0 ? (
        <Text style={type.muted}>{t("noDealers")}</Text>
      ) : null}
      {Array.isArray(rows) && rows.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.dealerRow}
        >
          {rows.map((dealer) => (
            <Link
              key={dealer.id}
              href={{ pathname: "/partners/[id]", params: { id: dealer.id } } as Href}
              asChild
            >
              <Pressable accessibilityRole="link" style={styles.dealer}>
                {dealer.photoUrl ? (
                  <Image
                    source={{ uri: dealer.photoUrl }}
                    style={styles.dealerPhoto}
                    accessibilityIgnoresInvertColors
                  />
                ) : (
                  <View style={[styles.dealerPhoto, styles.dealerMark]}>
                    <Text style={styles.dealerMarkText}>
                      {dealer.shopName.slice(0, 1)}
                    </Text>
                  </View>
                )}
                <View style={styles.dealerBody}>
                  <Text style={styles.dealerName} numberOfLines={1}>
                    {dealer.shopName}
                  </Text>
                  <Text style={styles.dealerMeta}>
                    {dealer.count === 1
                      ? t("oneVehicle")
                      : fill(t("vehiclesCount"), { count: String(dealer.count) })}
                  </Text>
                  {dealer.reviewed ? null : (
                    <View style={styles.newBadge}>
                      <Text style={styles.newBadgeText}>{t("newListing")}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </Link>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

// Thin bands that blend the top of the road scene into the navy hero.
const FADE_STEPS = 30;
const FADE_BAND = 2;
const FADE = Array.from(
  { length: FADE_STEPS },
  (_, index) => 1 - (index + 1) / (FADE_STEPS + 1),
);

const STEPS = ["stepBrowse", "stepBook", "stepPay", "stepRide"] as const;
const STEP_ART = [
  art.featureBrowse,
  art.featureBook,
  art.featurePay,
  art.featureConfirmed,
];

function HowItWorks() {
  return (
    <View style={styles.section}>
      <SectionHeader title={t("howItWorks")} />
      <Card>
        {STEPS.map((key, index) => (
          <View key={key} style={styles.step}>
            <Image
              source={STEP_ART[index]}
              style={styles.stepArt}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{t(key)}</Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

function groupDealers(hits: Hit[]): DealerCard[] {
  const seen = new Map<string, DealerCard>();
  for (const hit of hits) {
    const row = seen.get(hit.partner.id) ?? {
      id: hit.partner.id,
      shopName: hit.partner.shopName,
      count: 0,
      photoUrl: hit.photoUrl,
      reviewed: false,
    };
    row.count += 1;
    if (!row.photoUrl && hit.photoUrl) row.photoUrl = hit.photoUrl;
    if (hit.reviewCount > 0 && hit.rating != null) row.reviewed = true;
    seen.set(hit.partner.id, row);
  }
  return [...seen.values()];
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.mist },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoMark: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.navy,
  },
  logoGlyph: { color: colors.white, fontSize: 18, fontWeight: "900" },
  logoText: {
    color: colors.navy,
    fontSize: 21,
    fontWeight: "900",
    fontStyle: "italic",
    letterSpacing: -0.5,
  },
  logoAccent: { color: colors.blue },
  logoTag: { color: colors.muted, fontSize: 11, fontWeight: "600", marginTop: -2 },
  town: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  townPin: { color: colors.blue, fontSize: 14, fontWeight: "800" },
  townText: { color: colors.navy, fontSize: 13, fontWeight: "700" },
  screen: { flexGrow: 1, gap: 16, padding: 16, paddingBottom: 32 },
  hero: {
    overflow: "hidden",
    gap: 6,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 150,
  },
  heroScene: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: 150,
  },
  heroFade: {
    position: "absolute",
    left: 0,
    right: 0,
    height: FADE_BAND,
    backgroundColor: colors.navy,
  },
  heroScooter: {
    position: "absolute",
    right: 14,
    bottom: 52,
    width: 112,
    height: 112 / ratio.scooter,
  },
  deskHero: {
    overflow: "hidden",
    gap: 6,
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
    padding: 20,
  },
  heroKicker: {
    color: "#9db9f5",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  heroTitle: { color: colors.white, fontSize: 27, fontWeight: "900", lineHeight: 33 },
  heroBody: { color: "#d4e0fb", fontSize: 15, lineHeight: 21, maxWidth: 320 },
  searchCard: {
    marginTop: -40,
    marginHorizontal: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    padding: 16,
    ...shadow,
  },
  section: { gap: 10 },
  dealerRow: { gap: 12, paddingRight: 8, paddingBottom: 6 },
  dealer: {
    width: 158,
    overflow: "hidden",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  dealerPhoto: { height: 96, width: "100%", backgroundColor: colors.line },
  dealerMark: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.navy,
  },
  dealerMarkText: { color: colors.white, fontSize: 32, fontWeight: "900" },
  dealerBody: { gap: 3, padding: 12 },
  dealerName: { color: colors.navy, fontSize: 15, fontWeight: "800" },
  dealerMeta: { color: colors.muted, fontSize: 12 },
  newBadge: {
    alignSelf: "flex-start",
    marginTop: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  newBadgeText: { color: colors.blue, fontSize: 11, fontWeight: "800" },
  step: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepArt: { width: 48, height: 48 / ratio.feature },
  stepDot: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: colors.navy,
  },
  stepNumber: { color: colors.white, fontSize: 13, fontWeight: "800" },
  stepText: { flex: 1, color: colors.navy, fontSize: 15, lineHeight: 21 },
  signInCard: { backgroundColor: colors.blueSoft, borderColor: colors.blueLine },
});
