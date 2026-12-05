import { useEffect, useState } from "react";
import {
  kolkataDay,
  kolkataIso,
  CARS_ENABLED,
  type SessionUser,
} from "@drivekhom/shared";
import { type Href, Link, router } from "expo-router";
import {
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { art, ratio } from "@/art";
import { signOut } from "@/auth/api";
import { searchVehicles, type Hit } from "@/customer/data";
import { fill, t } from "@/i18n";
import { ShopDesk } from "@/partner/shop";
import { PushPrompt } from "@/push";
import { Button, Card, colors, ListRow, radius, SectionHeader, shadow, type } from "@/ui";

/** Top header for the Home screen (mobile). */
export function AppHeader({
  subtitle,
  showBell,
  onOpenNotifications,
  user,
  onSignIn,
  onSignedOut,
}: {
  subtitle?: string;
  showBell?: boolean;
  onOpenNotifications?: () => void;
  user?: SessionUser | null;
  onSignIn?: () => void;
  onSignedOut?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const signedIn = Boolean(user);
  const menuTo = (href: Href) => {
    setMenuOpen(false);
    router.push(href);
  };
  return (
    <>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        {/* Keep the center logo stable by using fixed-width left/right slots. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Menu"
          onPress={() => setMenuOpen(true)}
          style={({ pressed }) => [
            styles.headerSlot,
            styles.iconButton,
            pressed ? styles.pressed : null,
          ]}
          hitSlop={10}
        >
          <MenuIcon />
        </Pressable>
        <View style={styles.headerCenter}>
          <View style={styles.brand}>
            <View style={styles.logoMark}>
              <Text style={styles.logoGlyph}>◢</Text>
            </View>
            <View>
              <Text style={styles.logoText}>
                Dwi<Text style={styles.logoAccent}>jo</Text>
              </Text>
              {/* We hide the tagline on mobile to match the web header density. */}
              <Text style={styles.srOnly}>{subtitle ?? t("tagline")}</Text>
            </View>
          </View>
        </View>
        <View style={styles.headerRight}>
          {showBell ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("notificationsTitle")}
              onPress={onOpenNotifications}
              style={({ pressed }) => [
                styles.bellButton,
                pressed ? { opacity: 0.85 } : null,
              ]}
              hitSlop={10}
            >
              <BellIcon />
            </Pressable>
          ) : (
            <View style={styles.bellButton} />
          )}
        </View>
      </View>
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.menuScrim} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={() => {}}>
            <View style={styles.menuHead}>
              <Text style={styles.menuTitle}>Menu</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                onPress={() => setMenuOpen(false)}
                style={styles.menuClose}
              >
                <Text style={styles.menuCloseGlyph}>×</Text>
              </Pressable>
            </View>
            {signedIn ? (
              <View style={styles.menuProfile}>
                <Text style={styles.menuName}>{user?.name || "Account"}</Text>
                {user?.phone ? <Text style={styles.menuPhone}>{user.phone}</Text> : null}
              </View>
            ) : null}
            <Pressable style={styles.menuItem} onPress={() => menuTo("/" as Href)}>
              <Text style={styles.menuItemText}>Home</Text>
            </Pressable>
            {user?.role === "customer" ? (
              <>
                <Pressable style={styles.menuItem} onPress={() => menuTo("/bookings" as Href)}>
                  <Text style={styles.menuItemText}>My trips</Text>
                </Pressable>
                <Pressable style={styles.menuItem} onPress={() => menuTo("/profile" as Href)}>
                  <Text style={styles.menuItemText}>Profile</Text>
                </Pressable>
              </>
            ) : null}
            {signedIn ? (
              <Pressable
                style={styles.menuItem}
                onPress={() => menuTo("/notifications" as Href)}
              >
                <Text style={styles.menuItemText}>{t("notificationsTitle")}</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.menuItem} onPress={() => menuTo("/map" as Href)}>
              <Text style={styles.menuItemText}>{t("map")}</Text>
            </Pressable>
            <Pressable style={styles.menuItem} onPress={() => menuTo("/sos" as Href)}>
              <Text style={styles.menuItemText}>{t("sosLink")}</Text>
            </Pressable>
            <View style={styles.menuDivider} />
            {signedIn ? (
              <Pressable
                style={styles.menuSignOut}
                onPress={() => {
                  setMenuOpen(false);
                  void signOut().then(() => onSignedOut?.());
                }}
              >
                <Text style={styles.menuSignOutText}>{t("signOut")}</Text>
              </Pressable>
            ) : (
              <Pressable
                style={styles.menuSignIn}
                onPress={() => {
                  setMenuOpen(false);
                  onSignIn?.();
                }}
              >
                <Text style={styles.menuSignInText}>{t("signIn")}</Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function BellIcon() {
  return (
    <View style={styles.bellWrap} accessibilityElementsHidden={true}>
      <View style={styles.bellBody} />
      <View style={styles.bellBase} />
      <View style={styles.bellClapper} />
    </View>
  );
}

function MenuIcon() {
  return (
    <View style={styles.menuWrap} accessibilityElementsHidden={true}>
      <View style={styles.menuLine} />
      <View style={styles.menuLine} />
      <View style={styles.menuLine} />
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
      <AppHeader
        subtitle={user.role === "partner" ? t("partnerMode") : t("adminMode")}
        showBell
        user={user}
        onSignedOut={onSignedOut}
        onOpenNotifications={() => router.push("/notifications" as Href)}
      />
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
      <AppHeader
        showBell={Boolean(user)}
        user={user}
        onSignIn={onSignIn}
        onOpenNotifications={() => router.push("/notifications" as Href)}
      />
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
      >
        <ImageBackground
          source={art.roadPhoto}
          style={styles.hero}
          imageStyle={styles.heroImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        >
          <View style={styles.heroShade} />
          <Text accessibilityRole="header" style={styles.heroTitle}>
            {t("heroLine1")}
            {"\n"}
            {CARS_ENABLED ? t("heroLine2") : t("heroLine2NoCar")}
          </Text>
          <Text style={styles.heroBody}>{t("heroSub")}</Text>
          <Pressable
            accessibilityRole="search"
            accessibilityLabel={t("searchDealers")}
            onPress={() => router.push("/search" as Href)}
            style={({ pressed }) => [styles.searchBar, pressed ? styles.pressed : null]}
          >
            <Text style={styles.searchIcon}>⌕</Text>
            <Text style={styles.searchText}>{t("searchPlaceholder")}</Text>
          </Pressable>
        </ImageBackground>
        <VehicleKinds />
        {user ? <PushPrompt /> : null}
        <TopDealers />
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
    void searchVehicles({ ...window, locality: "Guwahati" })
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
      params: { ...window, locality: "Guwahati", type: "", latitude: "", longitude: "" },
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
                  <Image
                    source={art.roadPhoto}
                    style={styles.dealerPhoto}
                    resizeMode="cover"
                    accessibilityIgnoresInvertColors
                  />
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

const KINDS = [
  { type: "car", label: "car", image: art.carBlue, ratio: ratio.car },
  { type: "bike", label: "bike", image: art.bikeClassic, ratio: ratio.bike },
  { type: "scooter", label: "scooty", image: art.scooterBlue, ratio: ratio.scooter },
] as const;

/** Car, bike and scooty shortcuts into the search screen. */
function VehicleKinds() {
  const kinds = KINDS.filter((kind) => CARS_ENABLED || kind.type !== "car");
  return (
    <View style={styles.section}>
      <SectionHeader title={t("chooseVehicle")} />
      <View style={styles.kinds}>
        {kinds.map((kind) => (
          <Pressable
            key={kind.type}
            accessibilityRole="button"
            accessibilityLabel={t(kind.label)}
            onPress={() =>
              router.push({ pathname: "/search", params: { type: kind.type } } as Href)
            }
            style={({ pressed }) => [styles.kind, pressed ? styles.pressed : null]}
          >
            <Image
              source={kind.image}
              style={[styles.kindImage, { aspectRatio: kind.ratio }]}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
            <Text style={styles.kindText}>{t(kind.label)}</Text>
          </Pressable>
        ))}
      </View>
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
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  headerSlot: { width: 44, height: 44 },
  headerCenter: { flex: 1, alignItems: "center", justifyContent: "center" },
  headerRight: { width: 44, height: 44, alignItems: "flex-end", justifyContent: "center" },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  logoMark: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.blue,
  },
  logoGlyph: { color: colors.white, fontSize: 16, fontWeight: "900" },
  logoText: {
    color: colors.navy,
    fontSize: 21,
    fontWeight: "900",
    fontStyle: "italic",
    letterSpacing: -0.5,
  },
  logoAccent: { color: colors.blue },
  logoTag: { color: colors.muted, fontSize: 11, fontWeight: "600", marginTop: -2 },
  srOnly: { position: "absolute", left: -10000, width: 1, height: 1, overflow: "hidden" },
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
  // The floating tab bar sits over the last 84 px.
  screen: { flexGrow: 1, gap: 16, padding: 16, paddingBottom: 128 },
  hero: {
    minHeight: 300,
    overflow: "hidden",
    justifyContent: "flex-start",
    borderRadius: radius.xl,
    backgroundColor: colors.navy,
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 92,
  },
  heroImage: { borderRadius: radius.xl },
  heroShade: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(10, 20, 40, 0.45)",
  },
  searchBar: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    ...shadow,
  },
  searchIcon: { color: colors.navy, fontSize: 22, fontWeight: "700", lineHeight: 26 },
  searchText: { color: colors.muted, fontSize: 15 },
  pressed: { opacity: 0.85 },
  kinds: { flexDirection: "row", gap: 10 },
  kind: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  kindImage: { width: "90%", height: undefined, maxHeight: 52 },
  kindText: { color: colors.navy, fontSize: 13, fontWeight: "700" },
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
  heroTitle: {
    color: colors.white,
    fontSize: 30,
    fontWeight: "700",
    lineHeight: 36,
    textShadowColor: "rgba(0, 0, 0, 0.35)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  heroBody: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "500",
    marginTop: 6,
    textShadowColor: "rgba(0, 0, 0, 0.4)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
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
  signInCard: { backgroundColor: colors.blueSoft, borderColor: colors.blueLine },

  bellButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  bellWrap: { width: 22, height: 22, position: "relative" },
  bellBody: {
    position: "absolute",
    left: 1,
    right: 1,
    top: 5,
    height: 12,
    borderWidth: 2,
    borderColor: colors.navy,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: "transparent",
  },
  bellBase: {
    position: "absolute",
    left: 4,
    right: 4,
    bottom: 6,
    height: 2,
    backgroundColor: colors.navy,
    borderRadius: 2,
  },
  bellClapper: {
    position: "absolute",
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.navy,
    left: 9,
    bottom: 3,
  },
  iconButton: {
    alignItems: "flex-start",
    justifyContent: "center",
  },
  menuWrap: { width: 22, height: 18, justifyContent: "space-between" },
  menuLine: { height: 2, borderRadius: 2, backgroundColor: colors.navy },
  menuScrim: {
    flex: 1,
    backgroundColor: "rgba(7,22,55,0.45)",
    alignItems: "flex-end",
    justifyContent: "flex-start",
  },
  menuSheet: {
    width: "84%",
    maxWidth: 360,
    height: "100%",
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    gap: 4,
  },
  menuHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  menuTitle: { color: colors.navy, fontSize: 20, fontWeight: "900" },
  menuClose: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  menuCloseGlyph: { color: colors.muted, fontSize: 28, lineHeight: 28 },
  menuProfile: {
    borderRadius: radius.lg,
    backgroundColor: colors.mist,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  menuName: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  menuPhone: { color: colors.muted, fontSize: 13, marginTop: 2 },
  menuItem: {
    minHeight: 48,
    borderRadius: 12,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  menuItemText: { color: colors.navy, fontSize: 16, fontWeight: "700" },
  menuDivider: { height: 1, backgroundColor: colors.line, marginVertical: 10 },
  menuSignIn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: colors.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  menuSignInText: { color: colors.white, fontSize: 15, fontWeight: "800" },
  menuSignOut: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#fff1f2",
    alignItems: "center",
    justifyContent: "center",
  },
  menuSignOutText: { color: "#be123c", fontSize: 15, fontWeight: "800" },
});
