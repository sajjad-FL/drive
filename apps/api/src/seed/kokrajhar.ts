import { createHash } from "node:crypto";
import { Types, type Model } from "mongoose";
import type { VehicleType } from "@drivekhom/shared";
import {
  AuditLog,
  DocumentRecord,
  Partner,
  PickupPoint,
  Settings,
  User,
  Vehicle,
} from "../models/index.js";
import { initialSettings } from "../models/system.js";

const EXPIRY = new Date("2027-12-31T00:00:00.000Z");
const CONSENT_AT = new Date("2026-01-01T00:00:00.000Z");
const VEHICLE_PAPERS = ["rc", "permit", "insurance", "fitness", "puc"] as const;

type Shop = {
  n: number;
  shopName: string;
  owner: string;
  phone: string;
  address: string;
  coordinates: [number, number];
};

const SHOPS: Shop[] = [
  {
    n: 1,
    shopName: "TEST Rama Motors",
    owner: "Test Owner Rama",
    phone: "+919100000001",
    address: "TEST shop, JD Road, Kokrajhar, Assam 783370",
    coordinates: [90.2667, 26.4014],
  },
  {
    n: 2,
    shopName: "TEST Boro Auto",
    owner: "Test Owner Boro",
    phone: "+919100000002",
    address: "TEST shop, Station Road, Kokrajhar, Assam 783370",
    coordinates: [90.2718, 26.4086],
  },
  {
    n: 3,
    shopName: "TEST Assam Wheels",
    owner: "Test Owner Wheels",
    phone: "+919100000003",
    address: "TEST shop, Tengapara, Kokrajhar, Assam 783370",
    coordinates: [90.2584, 26.3928],
  },
];

type FleetItem = {
  shop: number;
  type: VehicleType;
  brand: string;
  model: string;
  hour: number;
  day: number;
  week: number;
  deposit: number;
  km: number;
  extra: number;
  late: number;
  fuel: "full_to_full" | "same_level";
};

const FLEET: FleetItem[] = [
  fleet(
    1,
    "scooter",
    "Honda",
    "Activa",
    5000,
    50000,
    300000,
    200000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    1,
    "scooter",
    "TVS",
    "Jupiter",
    5000,
    48000,
    280000,
    200000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    1,
    "scooter",
    "Suzuki",
    "Access",
    5500,
    55000,
    320000,
    200000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    1,
    "bike",
    "Hero",
    "Splendor",
    7000,
    70000,
    400000,
    300000,
    120,
    800,
    8000,
    "full_to_full",
  ),
  fleet(
    2,
    "scooter",
    "Honda",
    "Dio",
    5000,
    52000,
    300000,
    200000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    2,
    "scooter",
    "TVS",
    "Ntorq",
    6000,
    65000,
    380000,
    250000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    2,
    "bike",
    "Bajaj",
    "Pulsar 150",
    8000,
    90000,
    520000,
    400000,
    120,
    800,
    8000,
    "full_to_full",
  ),
  fleet(
    3,
    "scooter",
    "Yamaha",
    "RayZR",
    5500,
    58000,
    340000,
    200000,
    80,
    500,
    5000,
    "same_level",
  ),
  fleet(
    3,
    "bike",
    "Honda",
    "Shine",
    7000,
    75000,
    430000,
    300000,
    120,
    800,
    8000,
    "full_to_full",
  ),
  fleet(
    3,
    "bike",
    "TVS",
    "Apache",
    8500,
    95000,
    550000,
    400000,
    120,
    800,
    8000,
    "full_to_full",
  ),
];

function fleet(
  shop: number,
  type: VehicleType,
  brand: string,
  model: string,
  hour: number,
  day: number,
  week: number,
  deposit: number,
  km: number,
  extra: number,
  late: number,
  fuel: FleetItem["fuel"],
): FleetItem {
  return { shop, type, brand, model, hour, day, week, deposit, km, extra, late, fuel };
}

export function seedObjectId(key: string): Types.ObjectId {
  const hex = createHash("sha256")
    .update(`drivekhom-test:${key}`)
    .digest("hex")
    .slice(0, 24);
  return new Types.ObjectId(hex);
}

/** Monday–Saturday 09:00–20:00, Sunday closed. Times are Asia/Kolkata wall clocks. */
export function kokrajharOpeningHours() {
  return [0, 1, 2, 3, 4, 5, 6].map((day) =>
    day === 0
      ? { day, closed: true }
      : { day, closed: false, opens: "09:00", closes: "20:00" },
  );
}

export function buildSeedPlan() {
  const users = SHOPS.map((shop) => ({
    _id: seedObjectId(`user:${shop.n}`),
    phone: shop.phone,
    name: shop.owner,
    role: "partner" as const,
    status: "active" as const,
    verificationStatus: "approved" as const,
    isTestData: true,
    seedKey: `test:user:${shop.n}`,
  }));

  const partners = SHOPS.map((shop) => ({
    _id: seedObjectId(`partner:${shop.n}`),
    userId: seedObjectId(`user:${shop.n}`),
    shopName: shop.shopName,
    verificationStatus: "approved" as const,
    warningCount: 0,
    isTestData: true,
    seedKey: `test:partner:${shop.n}`,
  }));

  const pickupPoints = SHOPS.map((shop) => ({
    _id: seedObjectId(`point:${shop.n}`),
    partnerId: seedObjectId(`partner:${shop.n}`),
    name: shop.shopName,
    address: shop.address,
    location: { type: "Point" as const, coordinates: shop.coordinates },
    openingHours: kokrajharOpeningHours(),
    isTestData: true,
    seedKey: `test:point:${shop.n}`,
  }));

  const vehicles = FLEET.map((item, index) => {
    const n = index + 1;
    return {
      _id: seedObjectId(`vehicle:${n}`),
      partnerId: seedObjectId(`partner:${item.shop}`),
      pickupPointId: seedObjectId(`point:${item.shop}`),
      type: item.type,
      brand: item.brand,
      model: item.model,
      registrationNumber: `AS16T${String(n).padStart(4, "0")}`,
      photos: [`test/seed/photos/vehicle-${n}.jpg`],
      pricePerHourPaise: item.hour,
      pricePerDayPaise: item.day,
      pricePerWeekPaise: item.week,
      depositPaise: item.deposit,
      includedKmPerDay: item.km,
      extraKmRatePaise: item.extra,
      lateFeePerHourPaise: item.late,
      fuelRule: item.fuel,
      status: "approved" as const,
      listed: true,
      isTestData: true,
      seedKey: `test:vehicle:${n}`,
    };
  });

  const partnerDocuments = SHOPS.map((shop) => ({
    _id: seedObjectId(`document:partner:${shop.n}:rental_licence`),
    ownerType: "partner" as const,
    ownerId: seedObjectId(`partner:${shop.n}`),
    type: "rental_licence" as const,
    fileKey: `test/seed/documents/partner-${shop.n}-rental-licence`,
    expiresAt: EXPIRY,
    reviewStatus: "approved" as const,
    vehicleTypes: [] as string[],
    consent: {
      givenAt: CONSENT_AT,
      purpose: "Test seed: store this rental licence for partner verification.",
    },
    isTestData: true,
    seedKey: `test:document:partner:${shop.n}:rental_licence`,
  }));

  const vehicleDocuments = vehicles.flatMap((vehicle, index) =>
    VEHICLE_PAPERS.map((type) => ({
      _id: seedObjectId(`document:vehicle:${index + 1}:${type}`),
      ownerType: "vehicle" as const,
      ownerId: vehicle._id,
      type,
      fileKey: `test/seed/documents/vehicle-${index + 1}-${type}`,
      expiresAt: EXPIRY,
      reviewStatus: "approved" as const,
      vehicleTypes: [] as string[],
      isTestData: true,
      seedKey: `test:document:vehicle:${index + 1}:${type}`,
    })),
  );

  return {
    users,
    partners,
    pickupPoints,
    vehicles,
    documents: [...partnerDocuments, ...vehicleDocuments],
  };
}

async function upsert(model: Model<unknown>, doc: { _id: Types.ObjectId }) {
  const { _id, ...rest } = doc;
  await model.updateOne({ _id }, { $set: rest }, { upsert: true, runValidators: true });
}

/** Inserts or refreshes the Kokrajhar test shops. Leaves an existing Settings row alone. */
export async function applySeed(): Promise<{ partners: number; vehicles: number }> {
  const plan = buildSeedPlan();
  for (const user of plan.users) await upsert(User, user);
  for (const partner of plan.partners) await upsert(Partner, partner);
  for (const point of plan.pickupPoints) await upsert(PickupPoint, point);
  for (const vehicle of plan.vehicles) await upsert(Vehicle, vehicle);
  for (const document of plan.documents) await upsert(DocumentRecord, document);

  await Settings.updateOne(
    { key: initialSettings.key },
    { $setOnInsert: initialSettings },
    { upsert: true, runValidators: true },
  );

  await AuditLog.updateOne(
    { seedKey: "test:audit:seed" },
    {
      $setOnInsert: {
        action: "seed.test-data",
        targetType: "settings",
        targetId: initialSettings.key,
        at: new Date(),
        reason: "Loaded Kokrajhar test partners and two-wheelers.",
        isTestData: true,
        seedKey: "test:audit:seed",
      },
    },
    { upsert: true, runValidators: true },
  );

  return { partners: plan.partners.length, vehicles: plan.vehicles.length };
}
