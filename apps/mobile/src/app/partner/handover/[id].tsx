import { useState } from "react";
import { formatPaise } from "@drivekhom/shared";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text } from "react-native";
import { ApiError, isSixDigitCode } from "@/auth/api";
import { statusText } from "@/customer/data";
import { fill, t } from "@/i18n";
import { Button, Notice } from "@/ui";
import { handOver, vehicleName } from "@/partner/api";
import { Field, page } from "@/partner/form";
import { captureCompressed, uploadPrivate, type Shot } from "@/partner/upload";
import { useDesk } from "@/partner/use-desk";

export default function HandoverScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { desk, error, loading, reload } = useDesk();
  const [step, setStep] = useState(0);
  const [seen, setSeen] = useState(false);
  const [shots, setShots] = useState<Shot[]>([]);
  const [uploaded, setUploaded] = useState<string[] | null>(null);
  const [odometer, setOdometer] = useState("");
  const [fuel, setFuel] = useState("");
  const [otp, setOtp] = useState("");
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState("");
  const [pending, setPending] = useState(false);

  if (loading) return <Notice text={t("loading")} />;
  if (!desk || !id)
    return (
      <Notice
        text={error || t("somethingWrong")}
        action={t("tryAgain")}
        onAction={reload}
      />
    );
  const booking = desk.bookings.find((item) => item.id === id);
  if (!booking) return <Notice text={t("missingVehicle")} />;
  if (booking.status !== "CONFIRMED" || done) {
    return <Notice text={done || statusText(booking.status)} />;
  }

  const min = desk.handoverPhotoMin;

  return (
    <ScrollView contentContainerStyle={page.page}>
      <Text style={page.title}>{t("handover")}</Text>
      <Text style={page.body}>{vehicleName(desk, booking.vehicleId)}</Text>
      <Text style={page.body}>
        {fill(t("collectLocked"), {
          rent: formatPaise(booking.partnerPayablePaise),
          deposit: formatPaise(booking.depositPaise),
        })}
      </Text>
      {step === 0 ? (
        <Button
          label={t("sawLicence")}
          tone={seen ? "blue" : "navy"}
          onPress={() => setSeen((value) => !value)}
        />
      ) : null}
      {step === 1 ? (
        <>
          <Text style={page.body}>{fill(t("photosNeeded"), { count: String(min) })}</Text>
          <Text style={page.body}>
            {fill(t("photoCount"), { count: String(shots.length) })}
          </Text>
          <Button
            label={t("addPhoto")}
            tone="navy"
            onPress={() => {
              void captureCompressed().then((shot) => {
                if (!shot) {
                  setNote(t("cameraOff"));
                  return;
                }
                setUploaded(null);
                setShots((current) => [...current, shot]);
              });
            }}
          />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <Field
            label={t("odometer")}
            value={odometer}
            onChange={setOdometer}
            keyboard="number-pad"
          />
          <Field label={t("fuelLevel")} value={fuel} onChange={setFuel} />
        </>
      ) : null}
      {step === 3 ? (
        <Field
          label={t("customerCode")}
          value={otp}
          onChange={setOtp}
          keyboard="number-pad"
        />
      ) : null}
      {progress ? <Text style={page.body}>{progress}</Text> : null}
      {note ? <Text style={page.error}>{note}</Text> : null}
      {step > 0 ? (
        <Button
          label={t("back")}
          tone="navy"
          disabled={pending}
          onPress={() => setStep((value) => value - 1)}
        />
      ) : null}
      <Button
        label={pending ? t("pleaseWait") : step === 3 ? t("handOver") : t("next")}
        disabled={pending}
        onPress={() => {
          setNote("");
          if (step === 0) {
            if (!seen) {
              setNote(t("sawLicence"));
              return;
            }
            setStep(1);
            return;
          }
          if (step === 1) {
            if (shots.length < min) {
              setNote(fill(t("photosNeeded"), { count: String(min) }));
              return;
            }
            setStep(2);
            return;
          }
          if (step === 2) {
            if (!/^\d+$/.test(odometer) || fuel.trim() === "") {
              setNote(t("odometer"));
              return;
            }
            setStep(3);
            return;
          }
          if (!isSixDigitCode(otp)) {
            setNote(t("enterCode"));
            return;
          }
          setPending(true);
          void (
            uploaded && uploaded.length === shots.length
              ? Promise.resolve(uploaded)
              : uploadAll(shots, setProgress)
          )
            .then((photoKeys) => {
              setUploaded(photoKeys);
              return handOver(id, {
                photoKeys,
                odometerKm: Number(odometer),
                fuelNote: fuel.trim(),
                balancePaise: booking.partnerPayablePaise,
                depositPaise: booking.depositPaise,
                otp,
              });
            })
            .then((status) => setDone(statusText(status)))
            .catch((caught: unknown) => {
              setNote(caught instanceof ApiError ? caught.message : t("somethingWrong"));
              setPending(false);
            });
        }}
      />
    </ScrollView>
  );
}

async function uploadAll(
  shots: Shot[],
  setProgress: (text: string) => void,
): Promise<string[]> {
  const keys: string[] = [];
  for (let index = 0; index < shots.length; index += 1) {
    const shot = shots[index];
    if (!shot) continue;
    keys.push(
      await uploadPrivate(shot, {
        onProgress: (fraction) => {
          setProgress(
            `${fill(t("uploading"), { index: String(index + 1), total: String(shots.length) })} ${Math.round(fraction * 100)}%`,
          );
        },
        onRetry: () => setProgress(t("uploadRetry")),
      }),
    );
  }
  return keys;
}
