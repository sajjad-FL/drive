import { useEffect, useState } from "react";
import { LOCALITIES, formatPaise, kolkataIso, kolkataLabel } from "@drivekhom/shared";
import { Link, useLocalSearchParams } from "expo-router";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { art } from "@/art";
import { TripBackdrop } from "@/customer/trip-backdrop";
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
import {
  calendarUrl,
  longDay,
  returnClock,
  startsIn,
  timeOfDay,
  tripLength,
  tripProgress,
} from "@/customer/trip-time";
import { fill, t } from "@/i18n";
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
  shadow,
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
  const [reviewPending, setReviewPending] = useState(false);
  // Set once the send succeeds, so the card locks before the trip reloads.
  const [justReviewed, setJustReviewed] = useState<{ rating: number; comment: string } | null>(
    null,
  );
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

  const live = trip.status === "ON_TRIP" || trip.status === "INCIDENT";
  const ended =
    trip.status === "CANCELLED" ||
    trip.status === "EXPIRED" ||
    trip.status === "REJECTED" ||
    trip.status === "NO_SHOW";
  const photo = vehicle?.photoUrl
    ? { uri: vehicle.photoUrl }
    : vehicle?.type === "car"
      ? art.carBlue
      : vehicle?.type === "bike"
        ? art.bikeClassic
        : art.scooterBlue;
  const point = place ?? vehicle?.pickup;
  const total = trip.price.payNowPaise + trip.price.payAtPickupPaise;
  const left = returnClock(trip.returnAt);

  return (
    <Screen>
      {/* Hero: the vehicle, its status and the booking number, as on the website. */}
      <View style={styles.hero}>
        <Image
          source={photo}
          style={styles.heroPhoto}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
        />
        <View style={styles.headRow}>
          <Pill label={statusText(trip.status)} tone={statusTone(trip.status)} />
          {trip.status === "CONFIRMED" || trip.status === "REQUESTED" ? (
            <Text style={styles.soon}>{startsIn(trip.pickupAt)}</Text>
          ) : null}
        </View>
        <Text style={type.h1}>{name}</Text>
        <Text style={type.muted}>
          {shop?.shopName ?? vehicle?.partner.shopName ?? ""} · {tripLength(trip)}
        </Text>
      </View>

      {live ? (
        <View style={[styles.liveCard, left.late ? styles.liveLate : null]}>
          <TripBackdrop late={left.late} />
          <Text style={styles.liveKicker}>● {t("onTripNow").toUpperCase()}</Text>
          <Text style={styles.liveClock}>
            {fill(t(left.late ? "lateBy" : "returnIn"), { time: left.text })}
          </Text>
          <View style={styles.track}>
            <View
              style={[styles.trackFill, { width: `${Math.round(tripProgress(trip) * 100)}%` }]}
            />
          </View>
          <Text style={styles.liveSub}>
            {longDay(trip.returnAt)}, {timeOfDay(trip.returnAt)}
          </Text>
        </View>
      ) : null}

      {live ? (
        <Card style={styles.sosCard}>
          <Text style={[type.h3, styles.dangerInk]}>{t("needHelp")}</Text>
          <Button label={t("sendSos")} tone="danger" block onPress={() => ask("sos")} />
          <Button
            label={t("sosCall")}
            tone="outline"
            block
            onPress={() => void Linking.openURL("tel:112")}
          />
          <Link href="/sos" asChild>
            <Text style={styles.link}>{t("sosLink")}</Text>
          </Link>
          {placeFor === "sos" ? places() : null}
        </Card>
      ) : null}

      {trip.status === "CONFIRMED" ? (
        <View style={styles.codeCard}>
          <Text style={type.h3}>{t("pickupCode")}</Text>
          {code ? (
            <Text style={styles.code} selectable>
              {code.replace(/^(\d{3})(\d{3})$/, "$1 $2")}
            </Text>
          ) : (
            <Text style={type.muted}>{t("pickupCodeText")}</Text>
          )}
          {code ? null : (
            <Button
              label={t("pickupCodeShow")}
              block
              onPress={() => {
                void pickupCode(id).then(setCode).catch(fail);
              }}
            />
          )}
        </View>
      ) : null}

      {trip.status === "REQUESTED" ? (
        <Card style={styles.waitCard}>
          <Text style={type.h3}>{t("waitingTitle")}</Text>
          <Text style={type.muted}>{t("waitingText")}</Text>
        </Card>
      ) : null}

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

      {ended ? (
        <Card>
          <Text style={type.h3}>{t("endedTitle")}</Text>
          {vehicle ? (
            <Link href={{ pathname: "/vehicles/[id]", params: { id: vehicle.id } }} asChild>
              <Text style={styles.link}>↻ {t("bookAgain")}</Text>
            </Link>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Text style={type.h3}>{t("when")}</Text>
        <View style={styles.dates}>
          <View style={styles.dateCol}>
            <Text style={styles.dateLabel}>{t("pickup")}</Text>
            <Text style={styles.dateValue}>{longDay(trip.pickupAt)}</Text>
            <Text style={styles.dateTime}>{timeOfDay(trip.pickupAt)}</Text>
          </View>
          <Text style={styles.dateArrow}>→</Text>
          <View style={styles.dateCol}>
            <Text style={styles.dateLabel}>{t("return")}</Text>
            <Text style={styles.dateValue}>{longDay(trip.returnAt)}</Text>
            <Text style={styles.dateTime}>{timeOfDay(trip.returnAt)}</Text>
          </View>
        </View>
        {point ? (
          <View style={styles.placeRow}>
            <Text style={styles.placeGlyph}>⌖</Text>
            <View style={styles.flex}>
              <Text style={styles.dateValue}>{point.name}</Text>
              {point.address ? <Text style={type.muted}>{point.address}</Text> : null}
            </View>
          </View>
        ) : null}
      </Card>

      <View style={styles.quick}>
        {point ? (
          <Quick
            glyph="➤"
            label={t("directions")}
            onPress={() => openDirections(point.latitude, point.longitude)}
          />
        ) : null}
        {!ended ? (
          <Quick
            glyph="▦"
            label={t("addCalendar")}
            onPress={() =>
              void Linking.openURL(
                calendarUrl(trip, name, point ? `${point.name}, ${point.address}` : ""),
              )
            }
          />
        ) : null}
        {shop?.phone ? (
          <Quick glyph="☏" label={t("call")} onPress={() => openCall(shop.phone)} />
        ) : null}
        {shop?.phone ? (
          <Quick glyph="✆" label={t("whatsApp")} onPress={() => openWhatsApp(shop.phone)} />
        ) : null}
      </View>

      {trip.status === "CONFIRMED" || trip.status === "REQUESTED" ? (
        <Card>
          <Text style={type.h3}>{t("bringAlong")}</Text>
          {[t("bringLicence"), t("bringId"), t("bringDeposit")].map((line) => (
            <View key={line} style={styles.bring}>
              <Text style={styles.tick}>✓</Text>
              <Text style={styles.bringText}>{line}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      {!ended ? <Steps status={trip.status} /> : null}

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
        <MoneyRow label={t("totalLabel")} value={formatPaise(total)} strong />
        <MoneyRow label={t("payNow")} value={formatPaise(trip.price.payNowPaise)} />
        <MoneyRow label={t("payPickup")} value={formatPaise(trip.price.payAtPickupPaise)} />
      </Card>

      {bill ? (
        <Card>
          <Text style={type.h3}>{t("finalBill")}</Text>
          {bill.map((line) => (
            <MoneyRow key={line.label} label={line.label} value={formatPaise(line.paise)} />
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

      {trip.status === "COMPLETED" && (trip.review ?? justReviewed) ? (
        <Card>
          <Text style={type.h3}>{t("yourReview")}</Text>
          <View
            style={styles.stars}
            accessible
            accessibilityLabel={`${(trip.review ?? justReviewed)?.rating ?? 0} / 5`}
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <Text
                key={value}
                style={[
                  styles.star,
                  value <= ((trip.review ?? justReviewed)?.rating ?? 0) ? styles.starOn : null,
                ]}
              >
                ★
              </Text>
            ))}
          </View>
          {(trip.review ?? justReviewed)?.comment ? (
            <Text style={type.body}>{(trip.review ?? justReviewed)?.comment}</Text>
          ) : null}
          <Text style={type.muted}>{t("reviewLocked")}</Text>
        </Card>
      ) : trip.status === "COMPLETED" ? (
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
            label={reviewPending ? t("pleaseWait") : t("sendReview")}
            block
            disabled={reviewPending}
            onPress={() => {
              const stars = Math.min(5, Math.max(1, Math.round(rating)));
              setReviewPending(true);
              void sendReview(id, stars, comment.trim())
                .then(() => {
                  setJustReviewed({ rating: stars, comment: comment.trim() });
                  setNote(t("reviewSent"));
                })
                .catch(fail)
                .finally(() => setReviewPending(false));
            }}
          />
        </Card>
      ) : null}

      {/* Extend, help and cancel as rows that open in place, the same as the website. */}
      <View style={styles.rows}>
        {trip.status === "CONFIRMED" || trip.status === "ON_TRIP" ? (
          <Row glyph="＋" title={t("extendTrip")}>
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
                    if (order) await payBookingFee(order, id);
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
          </Row>
        ) : null}
        {live ? (
          <Row glyph="?" title={t("help")}>
            <Button label={t("help")} tone="outline" block onPress={() => ask("help")} />
            {placeFor === "help" ? places() : null}
          </Row>
        ) : null}
        {trip.status === "REQUESTED" || trip.status === "CONFIRMED" ? (
          <Row glyph="✕" title={t("cancelBooking")} danger>
            <Button
              label={t("cancelBooking")}
              tone="danger"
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
          </Row>
        ) : null}
      </View>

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

      {note ? <Text style={styles.note}>{note}</Text> : null}
      <ErrorText text={error} />
      <Text style={styles.idFull} selectable>
        {t("bookingId")} {trip.id}
      </Text>
    </Screen>
  );

  /** Localities to pick when the phone can't share where it is. */
  function places() {
    return (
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
                if (!kind) return;
                void withPlace(kind, locality)
                  .then(() => setTick((value) => value + 1))
                  .catch(fail);
              }}
            />
          ))}
        </View>
      </>
    );
  }
}

function Quick({ glyph, label, onPress }: { glyph: string; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.quickItem, pressed ? styles.pressed : null]}
    >
      <View style={styles.quickIcon}>
        <Text style={styles.quickGlyph}>{glyph}</Text>
      </View>
      <Text style={styles.quickLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const STEP_ORDER = ["REQUESTED", "CONFIRMED", "ON_TRIP", "RETURNED"] as const;

/** Where the booking is in four steps: sent, confirmed, picked up, returned. */
function Steps({ status }: { status: Trip["status"] }) {
  const reached =
    status === "COMPLETED" || status === "RETURNED" || status === "DISPUTED"
      ? 3
      : status === "ON_TRIP" || status === "INCIDENT"
        ? 2
        : status === "CONFIRMED"
          ? 1
          : 0;
  const labels = [t("stepRequested"), t("stepConfirmed"), t("stepOnTrip"), t("stepReturned")];
  return (
    <Card>
      <Text style={type.h3}>{t("stepsTitle")}</Text>
      {STEP_ORDER.map((step, index) => {
        const done = index <= reached;
        const last = index === STEP_ORDER.length - 1;
        return (
          <View key={step} style={styles.event}>
            <View style={styles.eventRail}>
              <View style={[styles.stepDot, done ? styles.stepDotOn : null]}>
                {done ? <Text style={styles.stepTick}>✓</Text> : null}
              </View>
              {last ? null : (
                <View style={[styles.eventLine, index < reached ? styles.stepLineOn : null]} />
              )}
            </View>
            <View style={styles.eventBody}>
              <Text style={[styles.eventTitle, done ? null : styles.stepTodo]}>
                {labels[index]}
              </Text>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/** A row that opens in place to show its form. */
function Row({
  glyph,
  title,
  danger = false,
  children,
}: {
  glyph: string;
  title: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.rowBox}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((now) => !now)}
        style={({ pressed }) => [styles.rowHead, pressed ? styles.pressed : null]}
      >
        <View style={[styles.rowIcon, danger ? styles.rowIconDanger : null]}>
          <Text style={[styles.rowGlyph, danger ? styles.dangerInk : null]}>{glyph}</Text>
        </View>
        <Text style={[styles.rowTitle, danger ? styles.dangerInk : null]}>{title}</Text>
        <Text style={styles.chevron}>{open ? "⌃" : "⌄"}</Text>
      </Pressable>
      {open ? <View style={styles.rowBody}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wide: { flex: 3 },
  pressed: { opacity: 0.8 },
  hero: {
    gap: 6,
    marginHorizontal: -16,
    marginTop: -16,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 18,
    backgroundColor: colors.white,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  heroPhoto: { width: "100%", height: 180 },
  headRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  soon: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  idFull: { color: colors.muted, fontSize: 12, textAlign: "center" },
  liveCard: {
    gap: 8,
    borderRadius: 22,
    backgroundColor: "#0f7a3d",
    padding: 16,
    ...shadow,
  },
  liveLate: { backgroundColor: "#b42318" },
  liveKicker: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  liveClock: { color: colors.white, fontSize: 26, fontWeight: "900" },
  liveSub: { color: "rgba(255,255,255,0.9)", fontSize: 13 },
  track: {
    height: 6,
    overflow: "hidden",
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  trackFill: { height: 6, borderRadius: 3, backgroundColor: colors.white },
  sosCard: { borderColor: colors.dangerSoft },
  codeCard: {
    gap: 10,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.blueLine,
    backgroundColor: colors.blueSoft,
    padding: 16,
  },
  code: {
    color: colors.navy,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: 6,
    textAlign: "center",
  },
  waitCard: { backgroundColor: colors.blueSoft, borderColor: colors.blueLine },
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
  dateTime: { color: colors.navy, fontSize: 13 },
  dateArrow: { color: colors.muted, fontSize: 18 },
  placeRow: {
    flexDirection: "row",
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
  },
  placeGlyph: { color: colors.blue, fontSize: 18 },
  quick: { flexDirection: "row", gap: 8 },
  quickItem: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  quickIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: colors.blueSoft,
  },
  quickGlyph: { color: colors.blue, fontSize: 18, fontWeight: "800" },
  quickLabel: { color: colors.navy, fontSize: 12, fontWeight: "700", textAlign: "center" },
  bring: { flexDirection: "row", gap: 10, alignItems: "center" },
  tick: { color: colors.ok, fontSize: 16, fontWeight: "900" },
  bringText: { flex: 1, color: colors.navy, fontSize: 14 },
  actions: { flexDirection: "row", gap: 8 },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
  dangerInk: { color: colors.danger },
  link: { color: colors.blue, fontSize: 15, fontWeight: "700", textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stars: { flexDirection: "row", gap: 6 },
  star: { color: colors.line, fontSize: 36 },
  starOn: { color: colors.star },
  event: { flexDirection: "row", gap: 12 },
  eventRail: { alignItems: "center", width: 22 },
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
  stepDot: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  stepDotOn: { borderColor: colors.ok, backgroundColor: colors.ok },
  stepTick: { color: colors.white, fontSize: 12, fontWeight: "900" },
  stepLineOn: { backgroundColor: colors.ok },
  stepTodo: { color: colors.muted, fontWeight: "600" },
  rows: {
    overflow: "hidden",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  rowBox: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowHead: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  rowIcon: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.blueSoft,
  },
  rowIconDanger: { backgroundColor: colors.dangerSoft },
  rowGlyph: { color: colors.blue, fontSize: 16, fontWeight: "900" },
  rowTitle: { flex: 1, color: colors.navy, fontSize: 15, fontWeight: "700" },
  chevron: { color: colors.muted, fontSize: 18 },
  rowBody: { gap: 10, paddingHorizontal: 14, paddingBottom: 14 },
  note: { color: colors.ok, fontSize: 15, fontWeight: "700" },
});
