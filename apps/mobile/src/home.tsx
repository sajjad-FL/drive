import { useEffect, useState } from "react";
import {
  kolkataDay,
  kolkataIso,
  LAUNCH_VEHICLE_TYPES,
  type Role,
  type SessionUser,
} from "@drivekhom/shared";
import { type Href, Link } from "expo-router";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { signOut } from "@/auth/api";
import { searchVehicles, type Hit } from "@/customer/data";
import { SearchForm } from "@/customer/search-form";
import { fill, t } from "@/i18n";
import { ShopDesk } from "@/partner/shop";
import { PushPrompt } from "@/push";
import { Button, colors } from "@/ui";

export function SignedIn({
  user,
  onSignedOut,
}: {
  user: SessionUser;
  onSignedOut: () => void;
}) {
  if (user.role === "customer") {
    return <CustomerHome user={user} onSignedOut={onSignedOut} />;
  }
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.kicker}>{t("town")}</Text>
      <Text style={styles.title}>{t("appName")}</Text>
      <PushPrompt />
      <RoleBody role={user.role} />
      <View style={styles.row}>
        <Link href="/sos" asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t("sosLink")}
            style={styles.sos}
          >
            <Text style={styles.sosText}>{t("sosLink")}</Text>
          </Pressable>
        </Link>
        <Link href="/map" asChild>
          <Pressable accessibilityRole="link" style={styles.map}>
            <Text style={styles.mapText}>{t("map")}</Text>
          </Pressable>
        </Link>
      </View>
      {user.role === "admin" ? null : (
        <Link href="/delete-account" asChild>
          <Pressable accessibilityRole="link" style={styles.map}>
            <Text style={styles.mapText}>{t("deleteAccount")}</Text>
          </Pressable>
        </Link>
      )}
      <Button
        label={t("signOut")}
        tone="navy"
        onPress={() => {
          void signOut().then(onSignedOut);
        }}
      />
    </ScrollView>
  );
}

export function CustomerHome({
  user,
  onSignIn,
  onSignedOut,
}: {
  user: SessionUser | null;
  onSignIn?: () => void;
  onSignedOut?: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.kicker}>{t("town")}</Text>
      <Text style={styles.headline}>{t("homeHeadline")}</Text>
      <Text style={styles.body}>
        {fill(t("customerIntro"), { kinds: LAUNCH_VEHICLE_TYPES.join(" or ") })}
      </Text>
      {user ? <PushPrompt /> : null}
      <SearchForm />
      <TopDealers />
      {user ? (
        <>
          <View style={styles.row}>
            <Link href="/bookings" asChild>
              <Pressable accessibilityRole="link" style={styles.map}>
                <Text style={styles.mapText}>{t("myBookings")}</Text>
              </Pressable>
            </Link>
            <Link href="/sos" asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t("sosLink")}
                style={styles.sos}
              >
                <Text style={styles.sosText}>{t("sosLink")}</Text>
              </Pressable>
            </Link>
          </View>
          <Link href="/delete-account" asChild>
            <Pressable accessibilityRole="link" style={styles.map}>
              <Text style={styles.mapText}>{t("deleteAccount")}</Text>
            </Pressable>
          </Link>
          <Button
            label={t("signOut")}
            tone="navy"
            onPress={() => {
              if (onSignedOut) void signOut().then(onSignedOut);
            }}
          />
        </>
      ) : (
        <Button label={t("signIn")} onPress={() => onSignIn?.()} />
      )}
    </ScrollView>
  );
}

type DealerCard = {
  id: string;
  shopName: string;
  count: number;
  photoUrl: string;
  reviewed: boolean;
};

function TopDealers() {
  const [rows, setRows] = useState<DealerCard[] | "loading" | "down">("loading");

  useEffect(() => {
    const day = kolkataDay(new Date(Date.now() + 24 * 60 * 60 * 1000));
    const pickupAt = kolkataIso(`${day}T09:00`);
    const returnAt = kolkataIso(`${day}T18:00`);
    if (!pickupAt || !returnAt) return;
    let cancelled = false;
    void searchVehicles({ pickupAt, returnAt, locality: "Kokrajhar" })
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

  return (
    <View style={styles.formGap}>
      <Text style={styles.section}>{t("topDealers")}</Text>
      {rows === "loading" ? <Text style={styles.body}>{t("loading")}</Text> : null}
      {rows === "down" ? <Text style={styles.body}>{t("dealersDown")}</Text> : null}
      {Array.isArray(rows) && rows.length === 0 ? (
        <Text style={styles.body}>{t("noDealers")}</Text>
      ) : null}
      {Array.isArray(rows) && rows.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.dealerRow}>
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
                    <View style={styles.dealerMark}>
                      <Text style={styles.dealerMarkText}>
                        {dealer.shopName.slice(0, 1)}
                      </Text>
                    </View>
                  )}
                  <Text style={styles.dealerName}>{dealer.shopName}</Text>
                  <Text style={styles.dealerMeta}>
                    {dealer.count === 1
                      ? t("oneVehicle")
                      : fill(t("vehiclesCount"), { count: String(dealer.count) })}
                    {dealer.reviewed ? "" : ` · ${t("newListing")}`}
                  </Text>
                </Pressable>
              </Link>
            ))}
          </View>
        </ScrollView>
      ) : null}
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

function RoleBody({ role }: { role: Role }) {
  if (role === "partner") {
    return (
      <>
        <Text style={styles.body}>{t("partnerIntro")}</Text>
        <ShopDesk />
      </>
    );
  }
  return <Text style={styles.body}>{t("adminIntro")}</Text>;
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
    backgroundColor: colors.mist,
  },
  kicker: {
    color: colors.blue,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  title: {
    color: colors.navy,
    fontSize: 36,
    fontWeight: "700",
  },
  headline: {
    color: colors.navy,
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 34,
  },
  section: {
    color: colors.navy,
    fontSize: 20,
    fontWeight: "700",
  },
  formGap: { gap: 12 },
  dealerRow: { flexDirection: "row", gap: 12 },
  dealer: {
    width: 160,
    overflow: "hidden",
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  dealerPhoto: { height: 96, width: 160, backgroundColor: colors.line },
  dealerMark: {
    height: 96,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.navy,
  },
  dealerMarkText: { color: colors.white, fontSize: 28, fontWeight: "700" },
  dealerName: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: "700",
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  dealerMeta: {
    color: colors.muted,
    fontSize: 13,
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  body: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 26,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  sos: {
    minHeight: 56,
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: colors.danger,
    paddingHorizontal: 18,
  },
  sosText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: "700",
  },
  map: {
    minHeight: 56,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.navy,
    paddingHorizontal: 18,
  },
  mapText: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: "700",
  },
});
