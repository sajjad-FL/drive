import { useEffect, useState } from "react";
import { formatPaise, kolkataLabel } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { art } from "@/art";
import { ApiError } from "@/auth/api";
import {
  createTrip,
  loadVehicle,
  quoteTrip,
  type DeliveryPoint,
  type Hit,
  type PriceLine,
} from "@/customer/data";
import { getSessionUser, onSessionChange } from "@/auth/session";
import { askPlace, payBookingFee } from "@/customer/device";
import { fill, t } from "@/i18n";
import { askSignIn } from "@/tab-bar";
import {
  ActionBar,
  Button,
  Card,
  colors,
  ErrorText,
  ListRow,
  MoneyRow,
  Notice,
  radius,
  RatingBadge,
  Screen,
  Segment,
  type,
} from "@/ui";

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function vehicleId(value: string): string {
  const match = /-([a-f0-9]{24})$/i.exec(value);
  return (match?.[1] ?? value).toLowerCase();
}

type Quote = { lines: PriceLine[]; payNowPaise: number; payAtPickupPaise: number };

export default function VehicleScreen() {
  const params = useLocalSearchParams<{
    id: string;
    pickupAt?: string;
    returnAt?: string;
  }>();
  const id = vehicleId(one(params.id));
  const pickupAt = one(params.pickupAt);
  const returnAt = one(params.returnAt);
  const [vehicle, setVehicle] = useState<Hit | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [delivery, setDelivery] = useState<DeliveryPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [signedIn, setSignedIn] = useState(() => Boolean(getSessionUser()));

  useEffect(() => onSessionChange((user) => setSignedIn(Boolean(user))), []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void loadVehicle(id)
      .then((next) => {
        if (!cancelled) setVehicle(next);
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
  }, [id]);

  useEffect(() => {
    if (!id || !pickupAt || !returnAt || !signedIn) return;
    let cancelled = false;
    void quoteTrip({
      vehicleId: id,
      pickupAt,
      returnAt,
      ...(delivery ? { delivery } : {}),
    })
      .then((price) => {
        if (!cancelled) setQuote(price);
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
  }, [id, pickupAt, returnAt, delivery, signedIn]);

  if (error && !vehicle) return <Notice text={error} />;
  if (!vehicle) return <Notice text={t("loading")} />;
  const fuel =
    vehicle.fuelRule === "full_to_full"
      ? t("fullToFull")
      : vehicle.fuelRule === "same_level"
        ? t("sameLevel")
        : vehicle.fuelRule;
  const hasDates = Boolean(pickupAt && returnAt);

  function chooseDelivery(mode: string) {
    setError("");
    if (mode === (delivery ? "delivery" : "pickup")) return;
    setQuote(null);
    if (mode === "pickup") {
      setDelivery(null);
      return;
    }
    setLocating(true);
    void askPlace()
      .then((point) => {
        if (!point) {
          setError(t("deliveryNeedsLocation"));
          setDelivery(null);
          return;
        }
        setDelivery(point);
      })
      .catch(() => {
        setError(t("deliveryNeedsLocation"));
        setDelivery(null);
      })
      .finally(() => setLocating(false));
  }

  function book() {
    setPending(true);
    setError("");
    void createTrip({
      vehicleId: id,
      pickupAt,
      returnAt,
      ...(delivery ? { delivery } : {}),
    })
      .then(async (created) => {
        let paid = false;
        if (created.order) {
          try {
            await payBookingFee(created.order, created.id);
            paid = true;
          } catch (caught: unknown) {
            setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
          }
        }
        router.replace({
          pathname: paid ? "/booked/[id]" : "/bookings/[id]",
          params: { id: created.id },
        } as Href);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
      })
      .finally(() => setPending(false));
  }

  return (
    <Screen
      padded={false}
      footer={
        <ActionBar>
          {quote ? (
            <View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{t("totalAmount")}</Text>
                <Text style={styles.total}>
                  {formatPaise(
                    quote.payNowPaise + quote.payAtPickupPaise - vehicle.depositPaise,
                  )}
                </Text>
              </View>
              <Text style={styles.totalHint}>
                {fill(t("feeSplit"), {
                  fee: formatPaise(quote.payNowPaise),
                  rest: formatPaise(quote.payAtPickupPaise - vehicle.depositPaise),
                  deposit: formatPaise(vehicle.depositPaise),
                })}
              </Text>
            </View>
          ) : null}
          {signedIn ? (
            <Button
              label={pending ? t("pleaseWait") : t("book")}
              disabled={pending || locating || !hasDates || !quote}
              block
              onPress={book}
            />
          ) : (
            <Button label={t("signInToBook")} block onPress={askSignIn} />
          )}
        </ActionBar>
      }
    >
      <View style={styles.photoWrap}>
        <Image
          source={
            vehicle.photoUrl
              ? { uri: vehicle.photoUrl }
              : vehicle.type === "car"
                ? art.carBlue
                : vehicle.type === "bike"
                  ? art.bikeClassic
                  : art.scooterBlue
          }
          style={styles.photo}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
      </View>
      <View style={styles.body}>
        <View style={styles.titleBlock}>
          <Text style={type.h1}>
            {vehicle.brand} {vehicle.model}
          </Text>
          <Text style={styles.price}>
            {formatPaise(vehicle.pricePerDayPaise)}
            <Text style={type.unit}> / {t("day")}</Text>
          </Text>
          <RatingBadge
            rating={vehicle.rating}
            count={vehicle.reviewCount}
            newLabel={t("newListing")}
          />
        </View>

        <Card>
          <ListRow
            glyph="⌂"
            title={vehicle.partner.shopName}
            subtitle={vehicle.pickup.address || t("viewDealer")}
            onPress={() =>
              router.push({
                pathname: "/partners/[id]",
                params: { id: vehicle.partner.id },
              } as Href)
            }
          />
        </Card>

        <Card>
          <Text style={type.h3}>▦ {t("selectDates")}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("changeDates")}
            onPress={() =>
              router.push({ pathname: "/search", params: { type: vehicle.type } } as Href)
            }
            style={({ pressed }) => [styles.dateRow, pressed ? styles.pressed : null]}
          >
            <Text style={styles.dateGlyph}>▤</Text>
            <Text style={styles.dateText}>
              {hasDates
                ? `${kolkataLabel(pickupAt)} – ${kolkataLabel(returnAt)}`
                : t("chooseDatesHint")}
            </Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Card>

        <Card>
          <Text style={type.h3}>{t("deliveryType")}</Text>
          <Segment
            items={[
              { id: "delivery", label: t("homeDelivery"), glyph: "⛟" },
              { id: "pickup", label: t("pickupFromDealer"), glyph: "⌂" },
            ]}
            value={delivery ? "delivery" : "pickup"}
            onChange={chooseDelivery}
          />
          <Text style={type.muted}>
            {locating
              ? t("findingYou")
              : delivery
                ? t("deliveryNote")
                : fill(t("pickupNote"), { place: vehicle.pickup.name })}
          </Text>
        </Card>

        {hasDates ? (
          <Card>
            <Text style={type.h3}>{t("priceDetails")}</Text>
            {!signedIn ? (
              <Text style={type.muted}>{t("signInForPrice")}</Text>
            ) : quote ? (
              <>
                {quote.lines.map((line) => (
                  <MoneyRow
                    key={line.label}
                    label={line.label}
                    detail={line.detail}
                    value={formatPaise(line.paise)}
                  />
                ))}
                <View style={styles.divider} />
                <MoneyRow
                  label={t("payNow")}
                  value={formatPaise(quote.payNowPaise)}
                  strong
                />
                <MoneyRow
                  label={t("payPickup")}
                  value={formatPaise(quote.payAtPickupPaise)}
                />
              </>
            ) : (
              <Text style={type.muted}>{error ? "" : t("loading")}</Text>
            )}
          </Card>
        ) : null}

        <Card>
          <Text style={type.h3}>{t("rideRules")}</Text>
          <Rule text={fill(t("included"), { km: String(vehicle.includedKmPerDay) })} />
          <Rule
            text={fill(t("extraKm"), { price: formatPaise(vehicle.extraKmRatePaise) })}
          />
          <Rule
            text={fill(t("lateFee"), { price: formatPaise(vehicle.lateFeePerHourPaise) })}
          />
          <Rule text={`${t("fuel")}: ${fuel}`} />
          <Rule
            text={fill(t("depositLine"), { amount: formatPaise(vehicle.depositPaise) })}
          />
        </Card>

        <ErrorText text={error} />
        {error.toLowerCase().includes("licence") ? (
          <Button
            label={t("licenceTitle")}
            block
            onPress={() =>
              router.push({
                pathname: "/licence",
                params: { type: vehicle.type },
              } as Href)
            }
          />
        ) : null}
      </View>
    </Screen>
  );
}

function Rule({ text }: { text: string }) {
  return (
    <View style={styles.rule}>
      <Text style={styles.ruleDot}>•</Text>
      <Text style={styles.ruleText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  photoWrap: { backgroundColor: colors.white, padding: 16, paddingBottom: 0 },
  photo: { width: "100%", height: 210, backgroundColor: colors.white },
  body: { gap: 14, paddingHorizontal: 16 },
  titleBlock: {
    gap: 6,
    marginHorizontal: -16,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 18,
    backgroundColor: colors.white,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  price: { color: colors.navy, fontSize: 22, fontWeight: "900" },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
  },
  dateGlyph: { color: colors.navy, fontSize: 18 },
  dateText: { flex: 1, color: colors.navy, fontSize: 15, fontWeight: "600" },
  chevron: { color: colors.muted, fontSize: 26, fontWeight: "300" },
  pressed: { opacity: 0.7 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
  rule: { flexDirection: "row", gap: 8 },
  ruleDot: { color: colors.blue, fontSize: 15, fontWeight: "900" },
  ruleText: { flex: 1, color: colors.navy, fontSize: 14, lineHeight: 20 },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  totalLabel: { color: colors.navy, fontSize: 16, fontWeight: "800" },
  totalHint: { color: colors.muted, fontSize: 12, marginTop: 2 },
  total: { color: colors.navy, fontSize: 20, fontWeight: "900" },
});
