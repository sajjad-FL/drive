import { useState } from "react";
import {
  CARS_ENABLED,
  LAUNCH_VEHICLE_TYPES,
  rupeeInput,
  rupeesToPaise,
} from "@drivekhom/shared";
import { type Href, Link, router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { ApiError } from "@/auth/api";
import { fill, t } from "@/i18n";
import { Button, Chip as UiChip, Notice } from "@/ui";
import {
  saveVehicle,
  type ShopPoint,
  type ShopVehicle,
  type VehicleInput,
} from "@/partner/api";
import { Field, page } from "@/partner/form";
import { captureCompressed, uploadPublic, type Shot } from "@/partner/upload";
import { useDesk } from "@/partner/use-desk";

function one(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

const KINDS = CARS_ENABLED
  ? [...LAUNCH_VEHICLE_TYPES, "car" as const]
  : [...LAUNCH_VEHICLE_TYPES];

export default function VehicleScreen() {
  const params = useLocalSearchParams<{ id?: string; create?: string }>();
  const id = one(params.id);
  const creating = one(params.create) === "1";
  const { desk, error, loading, reload } = useDesk();

  if (loading) return <Notice text={t("loading")} />;
  if (!desk)
    return (
      <Notice
        text={error || t("somethingWrong")}
        action={t("tryAgain")}
        onAction={reload}
      />
    );
  if (!id && !creating) {
    return (
      <ScrollView contentContainerStyle={page.page}>
        <Text style={page.title}>{t("vehicles")}</Text>
        {desk.vehicles.map((item) => (
          <Link
            key={item.id}
            href={{ pathname: "/partner/vehicle", params: { id: item.id } } as Href}
            asChild
          >
            <Pressable accessibilityRole="link">
              <Text style={page.body}>
                {item.brand} {item.model} · {item.registrationNumber} · {item.status}
                {item.listed ? "" : ` · ${t("notListed")}`}
              </Text>
            </Pressable>
          </Link>
        ))}
        <Link
          href={{ pathname: "/partner/vehicle", params: { create: "1" } } as Href}
          asChild
        >
          <Pressable accessibilityRole="link">
            <Text style={page.body}>{t("addVehicle")}</Text>
          </Pressable>
        </Link>
      </ScrollView>
    );
  }
  const vehicle = id ? (desk.vehicles.find((item) => item.id === id) ?? null) : null;
  if (id && !vehicle) return <Notice text={t("missingVehicle")} />;
  if (desk.pickups.length === 0) return <Notice text={t("needPickup")} />;

  return (
    <Editor
      key={vehicle?.id ?? "new"}
      vehicle={vehicle}
      pickups={desk.pickups}
      onSaved={() => router.back()}
    />
  );
}

function Editor({
  vehicle,
  pickups,
  onSaved,
}: {
  vehicle: ShopVehicle | null;
  pickups: ShopPoint[];
  onSaved: () => void;
}) {
  const [pickupPointId, setPickupPointId] = useState(
    vehicle?.pickupPointId || pickups[0]?.id || "",
  );
  const [type, setType] = useState(vehicle?.type || KINDS[0] || "scooter");
  const [brand, setBrand] = useState(vehicle?.brand ?? "");
  const [model, setModel] = useState(vehicle?.model ?? "");
  const [registration, setRegistration] = useState(vehicle?.registrationNumber ?? "");
  const [day, setDay] = useState(vehicle ? rupeeInput(vehicle.pricePerDayPaise) : "");
  // Left empty, the half day is half the day price.
  const [halfDay, setHalfDay] = useState(
    vehicle && vehicle.pricePerHalfDayPaise !== Math.round(vehicle.pricePerDayPaise / 2)
      ? rupeeInput(vehicle.pricePerHalfDayPaise)
      : "",
  );
  const [deposit, setDeposit] = useState(vehicle ? rupeeInput(vehicle.depositPaise) : "");
  const [late, setLate] = useState(
    vehicle ? rupeeInput(vehicle.lateFeePerHourPaise) : LATE_FEE_RUPEES,
  );
  const [fuel, setFuel] = useState(vehicle?.fuelRule || "full_to_full");
  const [shots, setShots] = useState<Shot[]>([]);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const kept = vehicle?.photos ?? [];

  return (
    <ScrollView contentContainerStyle={page.page}>
      <Text style={page.title}>
        {vehicle ? `${vehicle.brand} ${vehicle.model}` : t("addVehicle")}
      </Text>
      {vehicle ? (
        <Text style={page.body}>
          {vehicle.status}
          {vehicle.listed ? "" : ` · ${t("notListed")}`}
        </Text>
      ) : null}
      <Text style={page.body}>{t("reviewNote")}</Text>
      <Text style={page.body}>{t("pickupPoint")}</Text>
      <View style={page.row}>
        {pickups.map((point) => (
          <Chip
            key={point.id}
            label={point.name}
            on={pickupPointId === point.id}
            onPress={() => setPickupPointId(point.id)}
          />
        ))}
      </View>
      <Text style={page.body}>{t("vehicleType")}</Text>
      <View style={page.row}>
        {KINDS.map((kind) => (
          <Chip
            key={kind}
            label={kind}
            on={type === kind}
            onPress={() => setType(kind)}
          />
        ))}
      </View>
      <Field label={t("brand")} value={brand} onChange={setBrand} />
      <Field label={t("model")} value={model} onChange={setModel} />
      <Field label={t("registration")} value={registration} onChange={setRegistration} />
      <Field label={t("perDay")} value={day} onChange={setDay} keyboard="decimal-pad" />
      <Field
        label={t("perHalfDay")}
        value={halfDay}
        onChange={setHalfDay}
        keyboard="decimal-pad"
      />
      <Text style={page.body}>{t("halfDayRule")}</Text>
      <Field
        label={t("deposit")}
        value={deposit}
        onChange={setDeposit}
        keyboard="decimal-pad"
      />
      <Field
        label={t("lateHour")}
        value={late}
        onChange={setLate}
        keyboard="decimal-pad"
      />
      <View style={page.row}>
        <Chip
          label={t("fullToFull")}
          on={fuel === "full_to_full"}
          onPress={() => setFuel("full_to_full")}
        />
        <Chip
          label={t("sameLevel")}
          on={fuel === "same_level"}
          onPress={() => setFuel("same_level")}
        />
      </View>
      <Text style={page.body}>
        {fill(t("photoCount"), { count: String(kept.length + shots.length) })}
      </Text>
      <Button
        label={t("addPhoto")}
        tone="navy"
        onPress={() => {
          void captureCompressed().then((shot) => {
            if (!shot) {
              setError(t("cameraOff"));
              return;
            }
            setShots((current) => [...current, shot]);
          });
        }}
      />
      {progress ? <Text style={page.body}>{progress}</Text> : null}
      {error ? <Text style={page.error}>{error}</Text> : null}
      <Button
        label={pending ? t("pleaseWait") : t("saveVehicle")}
        disabled={pending}
        onPress={() => {
          const input = readInput({
            pickupPointId,
            type,
            brand,
            model,
            registration,
            day,
            halfDay,
            deposit,
            late,
            fuel,
            photos: kept,
          });
          if (!input || (kept.length === 0 && shots.length === 0)) {
            setError(kept.length + shots.length === 0 ? t("addPhoto") : t("enterAmount"));
            return;
          }
          setPending(true);
          setError("");
          void uploadShots(shots, setProgress)
            .then((keys) =>
              saveVehicle(vehicle?.id ?? "", { ...input, photos: [...kept, ...keys] }),
            )
            .then(onSaved)
            .catch((caught: unknown) => {
              setError(caught instanceof ApiError ? caught.message : t("somethingWrong"));
              setPending(false);
            });
        }}
      />
    </ScrollView>
  );
}

/** A late hour costs this much unless the shop sets its own. */
const LATE_FEE_RUPEES = "100";

function readInput(input: {
  pickupPointId: string;
  type: string;
  brand: string;
  model: string;
  registration: string;
  day: string;
  halfDay: string;
  deposit: string;
  late: string;
  fuel: string;
  photos: string[];
}): VehicleInput | null {
  const pricePerDayPaise = rupeesToPaise(input.day);
  const halfDayPaise = input.halfDay.trim() === "" ? null : rupeesToPaise(input.halfDay);
  const depositPaise = rupeesToPaise(input.deposit);
  const lateFeePerHourPaise = rupeesToPaise(input.late);
  if (
    pricePerDayPaise === null ||
    pricePerDayPaise === 0 ||
    (input.halfDay.trim() !== "" && halfDayPaise === null) ||
    (halfDayPaise ?? 0) > pricePerDayPaise ||
    depositPaise === null ||
    lateFeePerHourPaise === null ||
    input.brand.trim() === "" ||
    input.model.trim() === "" ||
    input.registration.trim().length < 4
  ) {
    return null;
  }
  return {
    pickupPointId: input.pickupPointId,
    type: input.type,
    brand: input.brand.trim(),
    model: input.model.trim(),
    registrationNumber: input.registration.trim(),
    photos: input.photos,
    // Rent is by the day and the half day: no hourly, weekly or kilometre rates.
    pricePerHourPaise: 0,
    pricePerDayPaise,
    pricePerHalfDayPaise: halfDayPaise ?? Math.round(pricePerDayPaise / 2),
    pricePerWeekPaise: 0,
    depositPaise,
    includedKmPerDay: 0,
    extraKmRatePaise: 0,
    lateFeePerHourPaise,
    fuelRule: input.fuel,
  };
}

async function uploadShots(
  shots: Shot[],
  setProgress: (text: string) => void,
): Promise<string[]> {
  const keys: string[] = [];
  for (let index = 0; index < shots.length; index += 1) {
    const shot = shots[index];
    if (!shot) continue;
    keys.push(
      await uploadPublic(shot, {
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

function Chip({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return <UiChip label={label} selected={on} onPress={onPress} />;
}
