import { useState } from "react";
import { formatPaise, rupeesToPaise } from "@drivekhom/shared";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text } from "react-native";
import { ApiError } from "@/auth/api";
import { statusText } from "@/customer/data";
import { fill, t } from "@/i18n";
import { Button, Notice } from "@/ui";
import { recordReturn, type BillLine, vehicleName } from "@/partner/api";
import { Field, page } from "@/partner/form";
import { captureCompressed, uploadPrivate, type Shot } from "@/partner/upload";
import { useDesk } from "@/partner/use-desk";

export default function ReturnScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { desk, error, loading, reload } = useDesk();
  const [step, setStep] = useState(0);
  const [shots, setShots] = useState<Shot[]>([]);
  const [uploaded, setUploaded] = useState<{ photos: string[]; damage: string[] } | null>(
    null,
  );
  const [odometer, setOdometer] = useState("");
  const [fuel, setFuel] = useState("");
  const [damage, setDamage] = useState("");
  const [amount, setAmount] = useState("");
  const [damageShot, setDamageShot] = useState<Shot | null>(null);
  const [progress, setProgress] = useState("");
  const [note, setNote] = useState("");
  const [bill, setBill] = useState<BillLine[] | null>(null);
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
  if (done && bill) {
    return (
      <ScrollView contentContainerStyle={page.page}>
        <Text style={page.title}>{done}</Text>
        <Text style={page.body}>{t("billAfter")}</Text>
        {bill.map((line) => (
          <Text key={line.label} style={page.body}>
            {line.label} · {formatPaise(line.paise)}
          </Text>
        ))}
      </ScrollView>
    );
  }
  if (booking.status !== "ON_TRIP") return <Notice text={statusText(booking.status)} />;

  const min = desk.handoverPhotoMin;

  return (
    <ScrollView contentContainerStyle={page.page}>
      <Text style={page.title}>{t("returnVehicle")}</Text>
      <Text style={page.body}>{vehicleName(desk, booking.vehicleId)}</Text>
      {step === 0 ? (
        <>
          <Text style={page.body}>{fill(t("photosNeeded"), { count: String(min) })}</Text>
          <Text style={page.body}>
            {fill(t("photoCount"), { count: String(shots.length) })}
          </Text>
          <Button
            label={t("addPhoto")}
            tone="navy"
            onPress={() => {
              setUploaded(null);
              void addShot(setShots, setNote);
            }}
          />
        </>
      ) : null}
      {step === 1 ? (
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
      {step === 2 ? (
        <>
          <Field label={t("damage")} value={damage} onChange={setDamage} />
          <Field
            label={t("damageAmount")}
            value={amount}
            onChange={setAmount}
            keyboard="decimal-pad"
          />
          <Button
            label={damageShot ? fill(t("photoCount"), { count: "1" }) : t("damagePhoto")}
            tone="navy"
            onPress={() => {
              void captureCompressed().then((shot) => {
                if (!shot) {
                  setNote(t("cameraOff"));
                  return;
                }
                setUploaded(null);
                setDamageShot(shot);
              });
            }}
          />
        </>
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
        label={pending ? t("pleaseWait") : step === 2 ? t("recordReturn") : t("next")}
        disabled={pending}
        onPress={() => {
          setNote("");
          if (step === 0) {
            if (shots.length < min) {
              setNote(fill(t("photosNeeded"), { count: String(min) }));
              return;
            }
            setStep(1);
            return;
          }
          if (step === 1) {
            if (!/^\d+$/.test(odometer) || fuel.trim() === "") {
              setNote(t("odometer"));
              return;
            }
            setStep(2);
            return;
          }
          const wantsDamage =
            damage.trim() !== "" || amount.trim() !== "" || damageShot !== null;
          const damagePaise = rupeesToPaise(amount);
          if (
            wantsDamage &&
            (damage.trim() === "" || damagePaise === null || !damageShot)
          ) {
            setNote(t("damagePhoto"));
            return;
          }
          setPending(true);
          void submit({
            id,
            shots,
            damageShot: wantsDamage ? damageShot : null,
            damage: damage.trim(),
            damagePaise: damagePaise ?? 0,
            odometer,
            fuel,
            setProgress,
            saved: uploaded,
            keep: setUploaded,
          })
            .then((result) => {
              setDone(statusText(result.status));
              setBill(result.lines);
            })
            .catch((caught: unknown) => {
              setNote(caught instanceof ApiError ? caught.message : t("somethingWrong"));
              setPending(false);
            });
        }}
      />
    </ScrollView>
  );
}

function addShot(
  setShots: (update: (current: Shot[]) => Shot[]) => void,
  setNote: (text: string) => void,
) {
  return captureCompressed().then((shot) => {
    if (!shot) {
      setNote(t("cameraOff"));
      return;
    }
    setShots((current) => [...current, shot]);
  });
}

async function submit(input: {
  id: string;
  shots: Shot[];
  damageShot: Shot | null;
  damage: string;
  damagePaise: number;
  odometer: string;
  fuel: string;
  setProgress: (text: string) => void;
  saved: { photos: string[]; damage: string[] } | null;
  keep: (keys: { photos: string[]; damage: string[] }) => void;
}) {
  const photoKeys =
    input.saved && input.saved.photos.length === input.shots.length
      ? input.saved.photos
      : await uploadAll(input.shots, input.setProgress, 0);
  const damageKeys = input.damageShot
    ? input.saved?.damage.length
      ? input.saved.damage
      : await uploadAll([input.damageShot], input.setProgress, input.shots.length)
    : [];
  input.keep({ photos: photoKeys, damage: damageKeys });
  return recordReturn(input.id, {
    photoKeys,
    odometerKm: Number(input.odometer),
    fuelNote: input.fuel.trim(),
    damage:
      input.damageShot && damageKeys[0]
        ? [
            {
              description: input.damage,
              amountPaise: input.damagePaise,
              photoKeys: [damageKeys[0]],
            },
          ]
        : [],
  });
}

async function uploadAll(
  shots: Shot[],
  setProgress: (text: string) => void,
  start: number,
) {
  const keys: string[] = [];
  for (let index = 0; index < shots.length; index += 1) {
    const shot = shots[index];
    if (!shot) continue;
    keys.push(
      await uploadPrivate(shot, {
        onProgress: (fraction) => {
          setProgress(
            `${fill(t("uploading"), {
              index: String(start + index + 1),
              total: String(start + shots.length),
            })} ${Math.round(fraction * 100)}%`,
          );
        },
        onRetry: () => setProgress(t("uploadRetry")),
      }),
    );
  }
  return keys;
}
