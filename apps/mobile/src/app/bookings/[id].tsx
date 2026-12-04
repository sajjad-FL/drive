import { useEffect, useState } from "react";
import { LOCALITIES, formatPaise, kolkataIso, kolkataLabel } from "@drivekhom/shared";
import { Link, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import {
  cancelTrip,
  decideBill,
  extendTrip,
  loadBill,
  loadShop,
  loadTrip,
  loadVehicle,
  orderFor,
  pickupCode,
  sendHelp,
  sendReview,
  sendSos,
  statusText,
  statusTone,
  type Hit,
  type Shop,
  type Trip,
} from "@/customer/data";
import {
  askPlace,
  openCall,
  openDirections,
  openWhatsApp,
  payBookingFee,
  takePrivatePhoto,
} from "@/customer/device";
import { t } from "@/i18n";
import {
  Button,
  Card,
  Chip,
  colors,
  ErrorText,
  Field,
  MoneyRow,
  Notice,
  Pill,
  radius,
  Screen,
  type,
} from "@/ui";

export default function BookingScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [trip, setTrip] = useState<Trip | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [vehicle, setVehicle] = useState<Hit | null>(null);
  const [bill, setBill] = useState<{ label: string; paise: number }[] | null>(null);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("18:00");
  const [extendPending, setExtendPending] = useState(false);
  const [reason, setReason] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [placeFor, setPlaceFor] = useState<"sos" | "help" | null>(null);
  const [tick, setTick] = useState(0);

  // Convert an ISO instant to the "YYYY-MM-DD" + "HH:mm" wall time strings used by kolkataIso().
  function toKolkataWallParts(iso: string): { date: string; time: string } | null {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(date);
    return { date: day, time };
  }

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void loadTrip(id)
      .then(async (next) => {
        if (cancelled) return;
        setTrip(next);
        const wall = toKolkataWallParts(next.returnAt);
        if (wall) {
          setReturnDate(wall.date);
          setReturnTime(wall.time);
        }
        const [place, lines, ride] = await Promise.all([
          loadShop(next.partnerId).catch(() => null),
          next.status === "RETURNED" || next.status === "COMPLETED" ? loadBill(id) : null,
          loadVehicle(next.vehicleId).catch(() => null),
        ]);
        if (cancelled) return;
        setShop(place);
        setVehicle(ride);
        setBill(lines?.lines ?? null);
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
  }, [id, tick]);

  if (error && !trip) return <Notice text={error} />;
  if (!trip || !id) return <Notice text={t("loading")} />;
  const place = shop?.pickups[0];
  const name = vehicle ? `${vehicle.brand} ${vehicle.model}` : t("yourVehicle");

  function fail(caught: unknown) {
    setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
  }

  async function withPlace(
    kind: "sos" | "help",
    point: { latitude: number; longitude: number },
  ) {
    if (kind === "sos") {
      await sendSos(id, point);
      return;
    }
    const photo = await takePrivatePhoto();
    if (!photo) throw new ApiError(t("cameraOff"), 0);
    await sendHelp(id, point, photo.fileKey);
  }

  function ask(kind: "sos" | "help") {
    void askPlace()
      .then((point) => {
        if (!point) {
          setPlaceFor(kind);
          return;
        }
        return withPlace(kind, point).then(() => setTick((value) => value + 1));
      })
      .catch(fail);
  }

  return (
    <Screen>
      <Card>
        <View style={styles.headRow}>
          <Pill label={statusText(trip.status)} tone={statusTone(trip.status)} />
          <Text style={styles.idSmall} selectable>
            #{trip.id.slice(-8).toUpperCase()}
          </Text>
        </View>
        {trip.status === "CONFIRMED" ? (
          <View style={styles.confirmed}>
            <Text style={styles.check}>✓</Text>
            <View style={styles.flex}>
              <Text style={type.h3}>{t("bookingConfirmed")}</Text>
              <Text style={type.muted}>{t("confirmedHint")}</Text>
            </View>
          </View>
        ) : null}
        <Text style={type.h1}>{name}</Text>
        <View style={styles.dates}>
          <View style={styles.dateCol}>
            <Text style={styles.dateLabel}>{t("pickup")}</Text>
            <Text style={styles.dateValue}>{kolkataLabel(trip.pickupAt)}</Text>
          </View>
          <Text style={styles.dateArrow}>→</Text>
          <View style={styles.dateCol}>
            <Text style={styles.dateLabel}>{t("return")}</Text>
            <Text style={styles.dateValue}>{kolkataLabel(trip.returnAt)}</Text>
          </View>
        </View>
        <Text style={styles.idFull} selectable>
          {t("bookingId")} {trip.id}
        </Text>
      </Card>

      {trip.status === "PAYMENT_PENDING" ? (
        <Button
          label={t("payFee")}
          block
          onPress={() => {
            void orderFor(id)
              .then((order) => payBookingFee(order, id))
              .then(() => {
                setNote(t("paymentSent"));
                setTick((value) => value + 1);
              })
              .catch(fail);
          }}
        />
      ) : null}

      {trip.status === "CONFIRMED" ? (
        <Card style={styles.codeCard}>
          <Text style={type.h3}>{t("pickupCode")}</Text>
          {code ? (
            <Text style={styles.code} selectable>
              {code}
            </Text>
          ) : (
            <Text style={type.muted}>{t("pickupCodeHint")}</Text>
          )}
          <Button
            label={t("showPickupCode")}
            block
            onPress={() => {
              void pickupCode(id).then(setCode).catch(fail);
            }}
          />
        </Card>
      ) : null}

      {shop ? (
        <Card>
          <Text style={type.h3}>{shop.shopName}</Text>
          {place ? <Text style={type.muted}>{place.address}</Text> : null}
          <View style={styles.actions}>
            {place ? (
              <View style={styles.flex}>
                <Button
                  label={t("directions")}
                  tone="soft"
                  block
                  onPress={() => openDirections(place.latitude, place.longitude)}
                />
              </View>
            ) : null}
            {shop.phone ? (
              <>
                <View style={styles.flex}>
                  <Button
                    label={t("call")}
                    tone="soft"
                    block
                    onPress={() => openCall(shop.phone)}
                  />
                </View>
                <View style={styles.flex}>
                  <Button
                    label={t("whatsApp")}
                    tone="soft"
                    block
                    onPress={() => openWhatsApp(shop.phone)}
                  />
                </View>
              </>
            ) : null}
          </View>
        </Card>
      ) : null}

      <Card>
        <Text style={type.h3}>{t("priceDetails")}</Text>
        {trip.price.lines.map((line) => (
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
          value={formatPaise(trip.price.payNowPaise)}
          strong
        />
        <MoneyRow
          label={t("payPickup")}
          value={formatPaise(trip.price.payAtPickupPaise)}
        />
      </Card>

      {trip.status === "CONFIRMED" || trip.status === "ON_TRIP" ? (
        <Card>
          <Text style={type.h3}>{t("extendTrip")}</Text>
          <Text style={type.muted}>{t("newReturn")}</Text>
          <View style={styles.actions}>
            <View style={styles.wide}>
              <Field
                accessibilityLabel={`${t("newReturn")} ${t("date")}`}
                value={returnDate}
                onChangeText={setReturnDate}
                placeholder="2026-12-07"
              />
            </View>
            <View style={styles.flex}>
              <Field
                accessibilityLabel={`${t("newReturn")} ${t("time")}`}
                value={returnTime}
                onChangeText={setReturnTime}
              />
            </View>
          </View>
          <Button
            label={extendPending ? t("checkingFee") : t("extendTrip")}
            tone="outline"
            block
            onPress={() => {
              void (async () => {
                const returnAt = kolkataIso(`${returnDate}T${returnTime}`);
                if (!returnAt) {
                  setError(t("badDates"));
                  return;
                }
                setExtendPending(true);
                setError("");
                setNote("");
                try {
                  const order = await extendTrip(id, returnAt);
                  if (order) {
                    await payBookingFee(order, id);
                  }
                  setNote(t("returnUpdated"));
                  setTick((value) => value + 1);
                } catch (caught) {
                  fail(caught);
                } finally {
                  setExtendPending(false);
                }
              })();
            }}
            disabled={extendPending}
          />
        </Card>
      ) : null}

      {trip.status === "ON_TRIP" || trip.status === "INCIDENT" ? (
        <Card style={styles.dangerCard}>
          <Text style={[type.h3, styles.dangerInk]}>{t("needHelp")}</Text>
          <Button label={t("help")} tone="outline" block onPress={() => ask("help")} />
          <Button label={t("sendSos")} tone="danger" block onPress={() => ask("sos")} />
          <Link href="/sos" asChild>
            <Text style={styles.link}>{t("sosLink")}</Text>
          </Link>
          {placeFor ? (
            <>
              <Text style={type.muted}>{t("pickLocality")}</Text>
              <View style={styles.chips}>
                {LOCALITIES.map((locality) => (
                  <Chip
                    key={locality.name}
                    label={locality.name}
                    selected={false}
                    onPress={() => {
                      const kind = placeFor;
                      setPlaceFor(null);
                      void withPlace(kind, locality)
                        .then(() => setTick((value) => value + 1))
                        .catch(fail);
                    }}
                  />
                ))}
              </View>
            </>
          ) : null}
        </Card>
      ) : null}

      {bill ? (
        <Card>
          <Text style={type.h3}>{t("finalBill")}</Text>
          {bill.map((line) => (
            <MoneyRow
              key={line.label}
              label={line.label}
              value={formatPaise(line.paise)}
            />
          ))}
          {trip.status === "RETURNED" ? (
            <>
              <Button
                label={t("acceptBill")}
                block
                onPress={() => {
                  void decideBill(id, true, "")
                    .then(() => setTick((value) => value + 1))
                    .catch(fail);
                }}
              />
              <Field
                accessibilityLabel={t("reason")}
                value={reason}
                onChangeText={setReason}
                placeholder={t("reason")}
              />
              <Button
                label={t("disputeBill")}
                tone="outline"
                block
                onPress={() => {
                  void decideBill(id, false, reason)
                    .then(() => setTick((value) => value + 1))
                    .catch(fail);
                }}
              />
            </>
          ) : null}
        </Card>
      ) : null}

      {trip.status === "COMPLETED" ? (
        <Card>
          <Text style={type.h3}>{t("review")}</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Text
                key={value}
                accessibilityRole="button"
                accessibilityLabel={`${value} / 5`}
                accessibilityState={{ selected: value <= rating }}
                onPress={() => setRating(value)}
                style={[styles.star, value <= rating ? styles.starOn : null]}
              >
                ★
              </Text>
            ))}
          </View>
          <Field
            accessibilityLabel={t("reviewComment")}
            placeholder={t("reviewComment")}
            value={comment}
            onChangeText={setComment}
            multiline
          />
          <Button
            label={t("sendReview")}
            block
            onPress={() => {
              void sendReview(id, Math.min(5, Math.max(1, Math.round(rating))), comment)
                .then(() => setNote(t("reviewSent")))
                .catch(fail);
            }}
          />
        </Card>
      ) : null}

      {trip.history.length > 0 ? (
        <Card>
          <Text style={type.h3}>{t("timeline")}</Text>
          {trip.history.map((event, index) => {
            const last = index === trip.history.length - 1;
            return (
              <View key={`${event.to}${event.at}`} style={styles.event}>
                <View style={styles.eventRail}>
                  <View style={[styles.eventDot, last ? styles.eventDotOn : null]} />
                  {last ? null : <View style={styles.eventLine} />}
                </View>
                <View style={styles.eventBody}>
                  <Text style={styles.eventTitle}>{statusText(event.to)}</Text>
                  <Text style={type.muted}>
                    {kolkataLabel(event.at)}
                    {event.reason ? ` · ${event.reason}` : ""}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}

      {trip.status === "REQUESTED" || trip.status === "CONFIRMED" ? (
        <Button
          label={t("cancelBooking")}
          tone="outline"
          block
          onPress={() => {
            void cancelTrip(id)
              .then((message) => {
                setNote(message);
                setTick((value) => value + 1);
              })
              .catch(fail);
          }}
        />
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      <ErrorText text={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wide: { flex: 3 },
  headRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  idSmall: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  idFull: { color: colors.muted, fontSize: 12 },
  confirmed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: radius.md,
    backgroundColor: colors.okSoft,
    padding: 12,
  },
  check: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.ok,
    color: colors.white,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
    lineHeight: 40,
  },
  dates: { flexDirection: "row", alignItems: "center", gap: 10 },
  dateCol: {
    flex: 1,
    gap: 2,
    borderRadius: radius.md,
    backgroundColor: colors.mist,
    padding: 10,
  },
  dateLabel: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  dateValue: { color: colors.navy, fontSize: 14, fontWeight: "700" },
  dateArrow: { color: colors.muted, fontSize: 18 },
  codeCard: { backgroundColor: colors.blueSoft, borderColor: colors.blueLine },
  code: {
    color: colors.navy,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: 8,
    textAlign: "center",
  },
  actions: { flexDirection: "row", gap: 8 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
  dangerCard: { borderColor: colors.dangerSoft },
  dangerInk: { color: colors.danger },
  link: { color: colors.blue, fontSize: 15, fontWeight: "700", textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stars: { flexDirection: "row", gap: 6 },
  star: { color: colors.line, fontSize: 36 },
  starOn: { color: colors.star },
  event: { flexDirection: "row", gap: 12 },
  eventRail: { alignItems: "center", width: 14 },
  eventDot: {
    width: 12,
    height: 12,
    marginTop: 4,
    borderRadius: 6,
    backgroundColor: colors.blueLine,
  },
  eventDotOn: { backgroundColor: colors.blue },
  eventLine: { flex: 1, width: 2, backgroundColor: colors.line, marginVertical: 2 },
  eventBody: { flex: 1, gap: 2, paddingBottom: 12 },
  eventTitle: { color: colors.navy, fontSize: 15, fontWeight: "700" },
  note: { color: colors.ok, fontSize: 15, fontWeight: "700" },
});
