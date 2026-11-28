import { useEffect, useState } from "react";
import { kolkataLabel } from "@drivekhom/shared";
import { type Href, Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { ApiError } from "@/auth/api";
import { loadTrips, statusText } from "@/customer/data";
import { t } from "@/i18n";
import { colors, Notice } from "@/ui";

type Row = { id: string; status: Parameters<typeof statusText>[0]; pickupAt: string };

export default function BookingsScreen() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void loadTrips()
      .then((next) => {
        if (!cancelled) setRows(next);
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof ApiError && !caught.offline ? caught.message : t("offline"),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <Notice text={error} />;
  if (!rows) return <Notice text={t("loading")} />;
  if (rows.length === 0) return <Notice text={t("emptyBookings")} />;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {rows.map((row) => (
        <Link
          key={row.id}
          href={{ pathname: "/bookings/[id]", params: { id: row.id } } as Href}
          asChild
        >
          <Pressable accessibilityRole="link" style={styles.card}>
            <Text style={styles.title}>{statusText(row.status)}</Text>
            <Text style={styles.body}>{kolkataLabel(row.pickupAt)}</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.canvas },
  card: {
    gap: 4,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 16,
  },
  title: { color: colors.navy, fontSize: 20, fontWeight: "700" },
  body: { color: colors.muted, fontSize: 16 },
});
