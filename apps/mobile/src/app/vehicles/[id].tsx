import { useEffect, useRef, useState } from "react";
import { formatPaise, kolkataIso, openAtWall } from "@drivekhom/shared";
import { type Href, router, useLocalSearchParams } from "expo-router";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import { kolkataNow, TripDates, wallOf } from "@/customer/trip-dates";
import { fill, t } from "@/i18n";
import { askSignIn } from "@/tab-bar";
import {
  Button,
  Card,
  colors,
  ErrorText,
  ListRow,
  MoneyRow,
  Notice,
  radius,
  RatingBadge,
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
  const [datesOpen, setDatesOpen] = useState(false);
  // India wall time when the screen opened, for the date picker's "Today".
  const [now] = useState(kolkataNow);
  const scroller = useRef<ScrollViewInstance>(null);
  const datesAt = useRef(0);
  const insets = useSafeAreaInsets();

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
  // Dates from a search can land when this shop is closed: keep the picker open to fix them.
  const shutDates =
    hasDates &&
    (!openAtWall(wallOf(pickupAt), vehicle.pickup.openingHours) ||
      !openAtWall(wallOf(returnAt), vehicle.pickup.openingHours));

  /** Opens the date picker and scrolls to it, from the bottom bar. */
  function showDates() {
    setDatesOpen(true);
    scroller.current?.scrollTo({ y: Math.max(0, datesAt.current - 12), animated: true });
  }

  function changeDates(pickupWall: string, returnWall: string) {
    const nextPickup = kolkataIso(pickupWall);
    const nextReturn = kolkataIso(returnWall);
    if (!nextPickup || !nextReturn) {
      setError(t("badDates"));
      return;
    }
    setError("");
    setQuote(null);
    setDatesOpen(false);
    router.setParams({ pickupAt: nextPickup, returnAt: nextReturn });
  }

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

  const free = quote ? quote.payNowPaise === 0 : false;
  const bar = (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {quote ? (
        <View style={styles.barPrice}>
          <Text style={styles.barTotal}>
            {formatPaise(quote.payNowPaise + quote.payAtPickupPaise)}
          </Text>
          <Text style={styles.barSub}>
            {quote.payNowPaise > 0
              ? fill(t("nowAmount"), { amount: formatPaise(quote.payNowPaise) })
              : t("payPickup")}
          </Text>
        </View>
      ) : (
        <View style={styles.barPrice}>
          <Text style={styles.barTotal}>
            {formatPaise(vehicle.pricePerDayPaise)}
            <Text style={styles.barUnit}> / {t("day")}</Text>
          </Text>
          <Text style={styles.barSub}>{t("freeToBook")}</Text>
        </View>
      )}
      {/* The one booking action on the screen, as on the website's phone bar. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: pending || locating, busy: pending }}
        disabled={pending || locating}
        onPress={
          !signedIn ? askSignIn : !hasDates || (!quote && error) ? showDates : quote ? book : undefined
        }
        style={({ pressed }) => [
          styles.barButton,
          pending || (signedIn && hasDates && !quote && !error) ? styles.barBusy : null,
          pressed ? styles.pressed : null,
        ]}
      >
        <Text style={styles.barButtonText}>
          {pending
            ? t("pleaseWait")
            : !signedIn
              ? t("signInToBook")
              : !hasDates
                ? `▦  ${t("chooseDates")}`
                : !quote && error
                  ? `▦  ${t("changeDates")}`
                  : !quote
                    ? t("loading")
                    : free
                      ? t("requestBooking")
                      : t("bookPay")}
        </Text>
      </Pressable>
    </View>
  );

  return (
    <View style={styles.fill}>
    <ScrollView ref={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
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

        <View onLayout={(event) => (datesAt.current = event.nativeEvent.layout.y)}>
          <TripDates
            key={`${pickupAt}|${returnAt}`}
            pickup={hasDates ? wallOf(pickupAt) : undefined}
            ret={hasDates ? wallOf(returnAt) : undefined}
            now={now}
            hours={vehicle.pickup.openingHours}
            open={datesOpen || shutDates}
            onOpen={() => setDatesOpen(true)}
            onClose={() => setDatesOpen(false)}
            onChange={changeDates}
          />
        </View>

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

        {!hasDates ? (
          <Text style={styles.hint}>▦ {t("pickDatesForPrice")}</Text>
        ) : (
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
        )}

        <Card>
          <Text style={type.h3}>{t("termsTitle")}</Text>
          <Text style={type.muted}>{fill(t("termsBy"), { shop: vehicle.partner.shopName })}</Text>
          {vehicle.pickup.rules.map((rule) => (
            <Rule key={rule} text={rule} />
          ))}
          <Rule
            text={fill(t("halfDayPrice"), {
              price: formatPaise(vehicle.pricePerHalfDayPaise),
            })}
          />
          <Rule text={t("halfDayRule")} />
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
    </ScrollView>
    {bar}
    </View>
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
  fill: { flex: 1, backgroundColor: colors.mist },
  page: { gap: 16, paddingBottom: 24 },
  hint: {
    overflow: "hidden",
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    padding: 14,
    color: colors.muted,
    fontSize: 14,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: "rgba(255,255,255,0.97)",
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  barPrice: { flexShrink: 0 },
  barTotal: { color: colors.navy, fontSize: 18, fontWeight: "900" },
  barUnit: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  barSub: { color: colors.muted, fontSize: 12 },
  barButton: {
    flex: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.blue,
    paddingHorizontal: 12,
    shadowColor: colors.blue,
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  barBusy: { opacity: 0.6 },
  barButtonText: { color: colors.white, fontSize: 16, fontWeight: "800" },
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
