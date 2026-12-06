import { Partner, User } from "../models/identity.js";
import { DocumentRecord, PickupPoint, Vehicle } from "../models/catalog.js";
import { SlotLock } from "../models/booking.js";
import { AuditLog, Notification } from "../models/system.js";
import { HttpError } from "../http/errors.js";
import type { VehicleType } from "@drivekhom/shared";
import type {
  CatalogStores,
  CatalogUser,
  DocumentRecordView,
  PartnerRecord,
  PickupRecord,
  VehicleRecord,
} from "./catalog-store.js";

export function mongoCatalogStores(): CatalogStores {
  return {
    users: {
      async find(id) {
        const doc = await User.findById(id).lean();
        if (!doc) return null;
        return userFrom(doc);
      },
      async setRole(id, role) {
        const result = await User.updateOne({ _id: id }, { $set: { role } });
        if (result.matchedCount !== 1) throw new HttpError(404, "User not found");
      },
      async setName(id, name) {
        const result = await User.updateOne({ _id: id }, { $set: { name } });
        if (result.matchedCount !== 1) throw new HttpError(404, "User not found");
      },
      async setVerification(id, status, reason) {
        const result = await User.updateOne(
          { _id: id },
          { $set: { verificationStatus: status, reviewReason: reason } },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "User not found");
      },
      async listPending() {
        const docs = await User.find({ verificationStatus: "pending" }).lean();
        return docs.map((doc) => ({
          ...userFrom(doc),
          name: doc.name,
          phone: doc.phone,
        }));
      },
    },
    partners: {
      async insert(input) {
        try {
          const doc = await Partner.create(input);
          return partnerFrom(doc);
        } catch (error: unknown) {
          if (isDuplicate(error))
            throw new HttpError(409, "This account is already a partner");
          throw error;
        }
      },
      async findById(id) {
        const doc = await Partner.findById(id).lean();
        return doc ? partnerFrom(doc) : null;
      },
      async findByUserId(userId) {
        const doc = await Partner.findOne({ userId }).lean();
        return doc ? partnerFrom(doc) : null;
      },
      async setVerification(id, status, reason) {
        const result = await Partner.updateOne(
          { _id: id },
          { $set: { verificationStatus: status, reviewReason: reason } },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "Partner not found");
      },
      async setShopPhoto(id, photoKey) {
        const result = await Partner.updateOne(
          { _id: id },
          { $set: { shopPhotoKey: photoKey } },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "Partner not found");
      },
      async listPending() {
        const docs = await Partner.find({ verificationStatus: "pending" }).lean();
        return docs.map((doc) => partnerFrom(doc));
      },
    },
    pickups: {
      async insert(input) {
        const doc = await PickupPoint.create(pickupDoc(input));
        return pickupFrom(doc);
      },
      async update(id, input) {
        const result = await PickupPoint.updateOne(
          { _id: id },
          { $set: pickupDoc(input) },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "Pickup point not found");
      },
      async findById(id) {
        const doc = await PickupPoint.findById(id).lean();
        return doc ? pickupFrom(doc) : null;
      },
      async listForPartner(partnerId) {
        const docs = await PickupPoint.find({ partnerId }).lean();
        return docs.map((doc) => pickupFrom(doc));
      },
    },
    vehicles: {
      async insert(input) {
        try {
          const doc = await Vehicle.create(input);
          return vehicleFrom(doc);
        } catch (error: unknown) {
          if (isDuplicate(error)) {
            throw new HttpError(409, "That registration number is already listed");
          }
          throw error;
        }
      },
      async update(id, input) {
        try {
          const result = await Vehicle.updateOne({ _id: id }, { $set: input });
          if (result.matchedCount !== 1) throw new HttpError(404, "Vehicle not found");
        } catch (error: unknown) {
          if (isDuplicate(error)) {
            throw new HttpError(409, "That registration number is already listed");
          }
          throw error;
        }
      },
      async findById(id) {
        const doc = await Vehicle.findById(id).lean();
        return doc ? vehicleFrom(doc) : null;
      },
      async list() {
        const docs = await Vehicle.find().lean();
        return docs.map((doc) => vehicleFrom(doc));
      },
      async listForPartner(partnerId) {
        const docs = await Vehicle.find({ partnerId }).lean();
        return docs.map((doc) => vehicleFrom(doc));
      },
      async setReview(id, status, reason) {
        const result = await Vehicle.updateOne(
          { _id: id },
          { $set: { status, reviewReason: reason } },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "Vehicle not found");
      },
      async setListed(id, listed) {
        const result = await Vehicle.updateOne({ _id: id }, { $set: { listed } });
        if (result.matchedCount !== 1) throw new HttpError(404, "Vehicle not found");
      },
    },
    documents: {
      async insert(input) {
        const doc = await DocumentRecord.create({
          ownerType: input.ownerType,
          ownerId: input.ownerId,
          type: input.type as PaperType,
          fileKey: input.fileKey,
          expiresAt: input.expiresAt,
          reviewStatus: input.reviewStatus,
          reviewReason: input.reviewReason,
          vehicleTypes: input.vehicleTypes,
          expiryWarningsSent: input.warningsSent,
          ...(input.consentGivenAt
            ? {
                consent: { givenAt: input.consentGivenAt, purpose: input.consentPurpose },
              }
            : {}),
        });
        return documentFrom(doc);
      },
      async findById(id) {
        const doc = await DocumentRecord.findById(id).lean();
        return doc ? documentFrom(doc) : null;
      },
      async setReview(id, status, reason) {
        const result = await DocumentRecord.updateOne(
          { _id: id },
          { $set: { reviewStatus: status, reviewReason: reason } },
        );
        if (result.matchedCount !== 1) throw new HttpError(404, "Document not found");
      },
      async listApproved() {
        const docs = await DocumentRecord.find({ reviewStatus: "approved" }).lean();
        return docs.map((doc) => documentFrom(doc));
      },
      async listForOwners(ownerIds) {
        if (ownerIds.length === 0) return [];
        const docs = await DocumentRecord.find({
          ownerId: { $in: [...ownerIds] },
        }).lean();
        return docs.map((doc) => documentFrom(doc));
      },
      async listPending() {
        const docs = await DocumentRecord.find({ reviewStatus: "pending" }).lean();
        return docs.map((doc) => documentFrom(doc));
      },
      async list() {
        const docs = await DocumentRecord.find().lean();
        return docs.map((doc) => documentFrom(doc));
      },
      async remove(id) {
        await DocumentRecord.deleteOne({ _id: id });
      },
      async markWarned(id, warnDay) {
        await DocumentRecord.updateOne(
          { _id: id },
          { $addToSet: { expiryWarningsSent: warnDay } },
        );
      },
    },
    blocks: {
      async insert(input) {
        try {
          const doc = await SlotLock.create({
            vehicleId: input.vehicleId,
            from: input.from,
            to: input.to,
            expiresAt: input.to,
            purpose: "blocked",
          });
          return {
            id: String(doc._id),
            vehicleId: input.vehicleId,
            from: input.from,
            to: input.to,
          };
        } catch (error: unknown) {
          if (isDuplicate(error)) {
            throw new HttpError(409, "That time is already blocked");
          }
          throw error;
        }
      },
      async findById(id) {
        const doc = await SlotLock.findOne({ _id: id, purpose: "blocked" }).lean();
        if (!doc) return null;
        return {
          id: String(doc._id),
          vehicleId: String(doc.vehicleId),
          from: doc.from,
          to: doc.to,
        };
      },
      async overlaps(vehicleId, from, to, now) {
        const doc = await SlotLock.findOne({
          vehicleId,
          from: { $lt: to },
          to: { $gt: from },
          $or: [{ purpose: "blocked" }, { expiresAt: { $gt: now } }],
        }).lean();
        return doc !== null;
      },
      async listForVehicles(vehicleIds) {
        if (vehicleIds.length === 0) return [];
        const docs = await SlotLock.find({
          vehicleId: { $in: [...vehicleIds] },
          purpose: "blocked",
        }).lean();
        return docs.map((doc) => ({
          id: String(doc._id),
          vehicleId: String(doc.vehicleId),
          from: doc.from,
          to: doc.to,
        }));
      },
      async delete(id) {
        await SlotLock.deleteOne({ _id: id, purpose: "blocked" });
      },
    },
    audits: {
      async insert(record) {
        await AuditLog.create({
          ...(record.actorId ? { actorId: record.actorId } : {}),
          action: record.action,
          targetType: record.targetType,
          targetId: record.targetId,
          at: record.at,
          reason: record.reason,
        });
      },
      async recent(limit) {
        const docs = await AuditLog.find().sort({ at: -1 }).limit(limit).lean();
        return docs.map((doc) => ({
          actorId: doc.actorId ? String(doc.actorId) : null,
          action: doc.action,
          targetType: doc.targetType,
          targetId: doc.targetId,
          at: doc.at,
          reason: doc.reason ?? "",
        }));
      },
    },
    notifications: {
      async insert(input) {
        await Notification.create({ ...input, channel: "push" });
      },
    },
  };
}

function userFrom(doc: {
  _id: unknown;
  role: CatalogUser["role"];
  verificationStatus?: CatalogUser["verificationStatus"];
  reviewReason?: string;
  name?: string;
}): CatalogUser {
  return {
    id: String(doc._id),
    name: doc.name,
    role: doc.role,
    verificationStatus: doc.verificationStatus ?? "pending",
    reviewReason: doc.reviewReason ?? "",
  };
}

function partnerFrom(doc: {
  _id: unknown;
  userId: unknown;
  shopName: string;
  verificationStatus: PartnerRecord["verificationStatus"];
  reviewReason?: string;
  warningCount?: number;
  shopPhotoKey?: string;
  tradeLicenceKey?: string;
  aadhaarKey?: string;
  gstKey?: string;
}): PartnerRecord {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    shopName: doc.shopName,
    verificationStatus: doc.verificationStatus,
    reviewReason: doc.reviewReason ?? "",
    warningCount: doc.warningCount ?? 0,
    shopPhotoKey: doc.shopPhotoKey ?? "",
    tradeLicenceKey: doc.tradeLicenceKey ?? "",
    aadhaarKey: doc.aadhaarKey ?? "",
    gstKey: doc.gstKey ?? "",
  };
}

function pickupDoc(
  input: Omit<PickupRecord, "id" | "partnerId"> & { partnerId?: string },
) {
  return {
    ...(input.partnerId ? { partnerId: input.partnerId } : {}),
    name: input.name,
    address: input.address,
    location: { type: "Point" as const, coordinates: [input.longitude, input.latitude] },
    openingHours: input.openingHours,
    rules: input.rules ?? [],
  };
}

function pickupFrom(value: object & { _id: unknown }): PickupRecord {
  const doc = value as unknown as {
    partnerId: unknown;
    name: string;
    address: string;
    location?: { coordinates?: number[] };
    openingHours?: {
      day: number;
      closed: boolean;
      opens?: string | null;
      closes?: string | null;
    }[];
    rules?: string[];
  };
  const coordinates = doc.location?.coordinates ?? [];
  return {
    id: String(value._id),
    partnerId: String(doc.partnerId),
    name: doc.name,
    address: doc.address,
    longitude: coordinates[0] ?? 0,
    latitude: coordinates[1] ?? 0,
    openingHours: (doc.openingHours ?? []).map((hour) => ({
      day: hour.day,
      closed: hour.closed,
      ...(hour.opens ? { opens: hour.opens } : {}),
      ...(hour.closes ? { closes: hour.closes } : {}),
    })),
    rules: doc.rules ?? [],
  };
}

function vehicleFrom(doc: {
  _id: unknown;
  partnerId: unknown;
  pickupPointId: unknown;
  type: VehicleType;
  brand: string;
  model: string;
  registrationNumber: string;
  photos?: string[];
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise?: number | null;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: VehicleRecord["fuelRule"];
  status: VehicleRecord["status"];
  reviewReason?: string;
  listed?: boolean;
}): VehicleRecord {
  return {
    id: String(doc._id),
    partnerId: String(doc.partnerId),
    pickupPointId: String(doc.pickupPointId),
    type: doc.type,
    brand: doc.brand,
    model: doc.model,
    registrationNumber: doc.registrationNumber,
    photos: doc.photos ?? [],
    pricePerHourPaise: doc.pricePerHourPaise,
    pricePerDayPaise: doc.pricePerDayPaise,
    pricePerWeekPaise: doc.pricePerWeekPaise,
    pricePerHalfDayPaise: doc.pricePerHalfDayPaise ?? undefined,
    depositPaise: doc.depositPaise,
    includedKmPerDay: doc.includedKmPerDay,
    extraKmRatePaise: doc.extraKmRatePaise,
    lateFeePerHourPaise: doc.lateFeePerHourPaise,
    fuelRule: doc.fuelRule,
    status: doc.status,
    reviewReason: doc.reviewReason ?? "",
    listed: doc.listed ?? true,
  };
}

type PaperType =
  | "driving_licence"
  | "rental_licence"
  | "rc"
  | "permit"
  | "insurance"
  | "fitness"
  | "puc";

function documentFrom(value: object & { _id: unknown }): DocumentRecordView {
  const doc = value as unknown as {
    ownerType: DocumentRecordView["ownerType"];
    ownerId: unknown;
    type: string;
    fileKey: string;
    expiresAt: Date;
    reviewStatus: DocumentRecordView["reviewStatus"];
    reviewReason?: string | null;
    vehicleTypes?: VehicleType[] | null;
    expiryWarningsSent?: number[] | null;
    consent?: { givenAt?: Date | null; purpose?: string | null } | null;
  };
  return {
    id: String(value._id),
    ownerType: doc.ownerType,
    ownerId: String(doc.ownerId),
    type: doc.type,
    fileKey: doc.fileKey,
    expiresAt: doc.expiresAt,
    reviewStatus: doc.reviewStatus,
    reviewReason: doc.reviewReason ?? "",
    vehicleTypes: doc.vehicleTypes ?? [],
    consentGivenAt: doc.consent?.givenAt ?? null,
    consentPurpose: doc.consent?.purpose ?? "",
    warningsSent: doc.expiryWarningsSent ?? [],
  };
}

function isDuplicate(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === 11000
  );
}
