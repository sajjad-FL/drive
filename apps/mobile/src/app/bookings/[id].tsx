import { useEffect, useState } from "react";
import { LOCALITIES, formatPaise, kolkataIso, kolkataLabel } from "@drivekhom/shared";
import { Link, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ApiError } from "@/auth/api";
import {
  cancelTrip,
  decideBill,
  extendTrip,
  loadBill,
  loadShop,
  loadTrip,
  orderFor,
  pickupCode,
  sendHelp,
  sendReview,
  sendSos,
  statusText,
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
import { Button, colors, Notice } from "@/ui";

export default function BookingScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const [trip, setTrip] = useState<Trip | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [bill, setBill] = useState<{ label: string; paise: number }[] | null>(null);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [returnTime, setReturnTime] = useState("18:00");
  const [reason, setReason] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [placeFor, setPlaceFor] = useState<"sos" | "help" | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void loadTrip(id)
      .then(async (next) => {
        if (cancelled) return;
        setTrip(next);
        const [place, lines] = await Promise.all([
          loadShop(next.partnerId).catch(() => null),
          next.status === "RETURNED" || next.status === "COMPLETED" ? loadBill(id) : null,
        ]);
        if (cancelled) return;
        setShop(place);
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

  return (
    <ScrollView contentContainerStyle={styles.page}>
      {trip.status === "CONFIRMED" ? (
        <View style={styles.confirmed}>
          <Text style={styles.check}>✓</Text>
          <Text style={styles.title}>{t("bookingConfirmed")}</Text>
          <Text style={styles.body}>{t("bookingId")}</Text>
          <Text style={styles.id}>{trip.id}</Text>
        </View>
      ) : null}
      <Text style={styles.title}>{statusText(trip.status)}</Text>
      <Text style={styles.body}>
        {kolkataLabel(trip.pickupAt)} – {kolkataLabel(trip.returnAt)}
      </Text>
      {trip.history.map((event) => (
        <Text key={`${event.to}${event.at}`} style={styles.body}>
          {statusText(event.to)} · {event.reason} · {kolkataLabel(event.at)}
        </Text>
      ))}
      {trip.price.lines.map((line) => (
        <Text key={line.label} style={styles.body}>
          {line.label} · {formatPaise(line.paise)}
        </Text>
      ))}
      {place ? (
        <Button
          label={t("directions")}
          tone="navy"
          onPress={() => openDirections(place.latitude, place.longitude)}
        />
      ) : null}
      {shop?.phone ? (
        <>
          <Button label={t("call")} tone="navy" onPress={() => openCall(shop.phone)} />
          <Button
            label={t("whatsApp")}
            tone="navy"
            onPress={() => openWhatsApp(shop.phone)}
          />
        </>
      ) : null}
      {trip.status === "PAYMENT_PENDING" ? (
        <Button
          label={t("payFee")}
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
        <Button
          label={t("showPickupCode")}
          onPress={() => {
            void pickupCode(id).then(setCode).catch(fail);
          }}
        />
      ) : null}
      {code ? <Text style={styles.code}>{code}</Text> : null}
      {trip.status === "REQUESTED" || trip.status === "CONFIRMED" ? (
        <Button
          label={t("cancelBooking")}
          tone="navy"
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
      {trip.status === "CONFIRMED" || trip.status === "ON_TRIP" ? (
        <>
          <Text style={styles.body}>{t("newReturn")}</Text>
          <TextInput
            value={returnDate}
            onChangeText={setReturnDate}
            placeholder="2026-12-07"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <TextInput
            value={returnTime}
            onChangeText={setReturnTime}
            style={styles.input}
          />
          <Button
            label={t("extendTrip")}
            tone="navy"
            onPress={() => {
              const returnAt = kolkataIso(`${returnDate}T${returnTime}`);
              if (!returnAt) {
                setError(t("badDates"));
                return;
              }
              void extendTrip(id, returnAt)
                .then(async (order) => {
                  if (order) {
                    await payBookingFee(order, id);
                    setNote(t("paymentSent"));
                  }
                  setTick((value) => value + 1);
                })
                .catch(fail);
            }}
          />
        </>
      ) : null}
      {trip.status === "ON_TRIP" || trip.status === "INCIDENT" ? (
        <>
          <Button
            label={t("help")}
            tone="navy"
            onPress={() => {
              void askPlace()
                .then((point) => {
                  if (!point) {
                    setPlaceFor("help");
                    return;
                  }
                  return withPlace("help", point).then(() =>
                    setTick((value) => value + 1),
                  );
                })
                .catch(fail);
            }}
          />
          <Button
            label={t("sendSos")}
            tone="danger"
            onPress={() => {
              void askPlace()
                .then((point) => {
                  if (!point) {
                    setPlaceFor("sos");
                    return;
                  }
                  return withPlace("sos", point).then(() =>
                    setTick((value) => value + 1),
                  );
                })
                .catch(fail);
            }}
          />
          <Link href="/sos" asChild>
            <Text style={styles.link}>{t("sosLink")}</Text>
          </Link>
        </>
      ) : null}
      {placeFor
        ? LOCALITIES.map((locality) => (
            <Button
              key={locality.name}
              label={locality.name}
              tone="navy"
              onPress={() => {
                const kind = placeFor;
                setPlaceFor(null);
                void withPlace(kind, locality)
                  .then(() => setTick((value) => value + 1))
                  .catch(fail);
              }}
            />
          ))
        : null}
      {bill ? (
        <>
          <Text style={styles.title}>{t("finalBill")}</Text>
          {bill.map((line) => (
            <Text key={line.label} style={styles.body}>
              {line.label} · {formatPaise(line.paise)}
            </Text>
          ))}
        </>
      ) : null}
      {trip.status === "RETURNED" ? (
        <>
          <Button
            label={t("acceptBill")}
            onPress={() => {
              void decideBill(id, true, "")
                .then(() => setTick((value) => value + 1))
                .catch(fail);
            }}
          />
          <TextInput
            accessibilityLabel={t("reason")}
            value={reason}
            onChangeText={setReason}
            placeholder={t("reason")}
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          <Button
            label={t("disputeBill")}
            tone="navy"
            onPress={() => {
              void decideBill(id, false, reason)
                .then(() => setTick((value) => value + 1))
                .catch(fail);
            }}
          />
        </>
      ) : null}
      {trip.status === "COMPLETED" ? (
        <>
          <Text style={styles.body}>{t("review")}</Text>
          <TextInput
            accessibilityLabel={t("review")}
            value={String(rating)}
            onChangeText={(value) => setRating(Number(value) || 1)}
            keyboardType="number-pad"
            style={styles.input}
          />
          <TextInput value={comment} onChangeText={setComment} style={styles.input} />
          <Button
            label={t("sendReview")}
            onPress={() => {
              void sendReview(id, Math.min(5, Math.max(1, Math.round(rating))), comment)
                .then(() => setNote(t("sendReview")))
                .catch(fail);
            }}
          />
        </>
      ) : null}
      {note ? <Text style={styles.body}>{note}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 12, padding: 24, backgroundColor: colors.mist },
  confirmed: {
    alignItems: "center",
    gap: 8,
    borderRadius: 24,
    backgroundColor: colors.white,
    padding: 24,
  },
  check: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: "hidden",
    backgroundColor: colors.ok,
    color: colors.white,
    fontSize: 36,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 72,
  },
  id: {
    color: colors.navy,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  title: { color: colors.navy, fontSize: 28, fontWeight: "700" },
  body: { color: colors.navy, fontSize: 16, lineHeight: 24 },
  code: { color: colors.navy, fontSize: 48, fontWeight: "700", letterSpacing: 4 },
  link: { color: colors.blue, fontSize: 18, fontWeight: "700" },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    color: colors.navy,
    fontSize: 18,
  },
  error: { color: colors.danger, fontSize: 16, fontWeight: "700" },
});
