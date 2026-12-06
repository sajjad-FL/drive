import type { VehicleType } from "@drivekhom/shared";
import {
  DRIVING_LICENCE_CONSENT,
  LAUNCH_VEHICLE_TYPES,
  RENTAL_LICENCE_CONSENT,
} from "@drivekhom/shared";
import type { Actor } from "../auth/service.js";
import { HttpError } from "../http/errors.js";
import { shouldRelist } from "./expiry.js";
import type {
  BlockRecord,
  CatalogStores,
  CatalogUser,
  DocumentRecordView,
  PartnerRecord,
  PickupRecord,
  ShopPaper,
  ShopPapers,
  VehicleRecord,
} from "./catalog-store.js";

const VEHICLE_PAPERS = new Set(["rc", "permit", "insurance", "fitness", "puc"]);

export type VehicleInput = {
  pickupPointId: string;
  type: VehicleType;
  brand: string;
  model: string;
  registrationNumber: string;
  photos: string[];
  pricePerHourPaise: number;
  pricePerDayPaise: number;
  pricePerWeekPaise: number;
  pricePerHalfDayPaise?: number;
  depositPaise: number;
  includedKmPerDay: number;
  extraKmRatePaise: number;
  lateFeePerHourPaise: number;
  fuelRule: VehicleRecord["fuelRule"];
};

export type DocumentInput = {
  type: string;
  fileKey: string;
  expiresAt: Date;
  vehicleTypes: VehicleType[];
  consentPurpose?: string;
  vehicleId?: string;
  /** The name on a driving licence. It becomes the account name. */
  fullName?: string;
};

export function createCatalogService(stores: CatalogStores) {
  return {
    stores,
    async registerPartner(
      actor: Actor,
      shopName: string,
      papers?: ShopPapers,
    ): Promise<PartnerRecord> {
      const existing = await stores.partners.findByUserId(actor.userId);
      if (existing) throw new HttpError(409, "This account is already a partner");
      if (actor.role !== "customer") throw new HttpError(403, "Forbidden");
      const user = await requireUser(stores, actor.userId);
      if (user.role !== "customer") throw new HttpError(403, "Forbidden");
      const partner = await stores.partners.insert({
        userId: actor.userId,
        shopName,
        verificationStatus: "pending",
        reviewReason: "",
        warningCount: 0,
        ...(papers ?? {}),
      });
      await stores.users.setRole(actor.userId, "partner");
      return partner;
    },

    async addPickupPoint(
      actor: Actor,
      input: Omit<PickupRecord, "id" | "partnerId">,
    ): Promise<PickupRecord> {
      const partner = await requireApprovedPartner(stores, actor);
      return stores.pickups.insert({ ...input, partnerId: partner.id });
    },

    async updatePickupPoint(
      actor: Actor,
      id: string,
      input: Omit<PickupRecord, "id" | "partnerId">,
    ): Promise<PickupRecord> {
      const partner = await requireApprovedPartner(stores, actor);
      const point = await stores.pickups.findById(id);
      if (!point || point.partnerId !== partner.id) throw new HttpError(403, "Forbidden");
      await stores.pickups.update(id, input);
      return { ...point, ...input };
    },

    async createVehicle(
      actor: Actor,
      input: VehicleInput,
      carsEnabled: boolean,
    ): Promise<VehicleRecord> {
      const partner = await requireApprovedPartner(stores, actor);
      assertVehicleType(input.type, carsEnabled);
      assertOwnPhotos(actor, input.photos);
      await assertOwnPickup(stores, partner.id, input.pickupPointId);
      return stores.vehicles.insert({
        ...input,
        registrationNumber: input.registrationNumber.toUpperCase(),
        partnerId: partner.id,
        // No per-vehicle review: the dealer was approved once, so the vehicle is live.
        status: "approved",
        reviewReason: "",
        listed: true,
      });
    },

    async updateVehicle(
      actor: Actor,
      id: string,
      input: VehicleInput,
      carsEnabled: boolean,
    ): Promise<VehicleRecord> {
      const partner = await requireApprovedPartner(stores, actor);
      const vehicle = await stores.vehicles.findById(id);
      if (!vehicle || vehicle.partnerId !== partner.id)
        throw new HttpError(403, "Forbidden");
      assertVehicleType(input.type, carsEnabled);
      assertOwnPhotos(actor, input.photos);
      await assertOwnPickup(stores, partner.id, input.pickupPointId);
      const next = {
        ...input,
        registrationNumber: input.registrationNumber.toUpperCase(),
        status: "approved" as const,
        reviewReason: "",
        listed: vehicle.listed,
      };
      await stores.vehicles.update(id, next);
      return { ...vehicle, ...next };
    },

    async addBlock(
      actor: Actor,
      vehicleId: string,
      from: Date,
      to: Date,
      now: Date,
    ): Promise<BlockRecord> {
      const partner = await requireApprovedPartner(stores, actor);
      const vehicle = await stores.vehicles.findById(vehicleId);
      if (!vehicle || vehicle.partnerId !== partner.id)
        throw new HttpError(403, "Forbidden");
      if (!(from < to)) throw new HttpError(400, "The block end must be after the start");
      if (await stores.blocks.overlaps(vehicleId, from, to, now)) {
        throw new HttpError(409, "Those dates are already taken");
      }
      return stores.blocks.insert({ vehicleId, from, to });
    },

    async removeBlock(actor: Actor, vehicleId: string, blockId: string): Promise<void> {
      const partner = await requireApprovedPartner(stores, actor);
      const block = await stores.blocks.findById(blockId);
      if (!block || block.vehicleId !== vehicleId)
        throw new HttpError(404, "Block not found");
      const vehicle = await stores.vehicles.findById(block.vehicleId);
      if (!vehicle || vehicle.partnerId !== partner.id)
        throw new HttpError(403, "Forbidden");
      await stores.blocks.delete(blockId);
    },

    async addDrivingLicence(
      actor: Actor,
      input: DocumentInput,
      now: Date,
    ): Promise<DocumentRecordView> {
      if (actor.role === "admin") throw new HttpError(403, "Forbidden");
      const fullName = input.fullName?.trim() ?? "";
      if (fullName) await stores.users.setName(actor.userId, fullName);
      return saveDocument(stores, {
        ownerType: "user",
        ownerId: actor.userId,
        type: "driving_licence",
        fileKey: input.fileKey,
        expiresAt: input.expiresAt,
        vehicleTypes: input.vehicleTypes,
        consentPurpose: input.consentPurpose ?? "",
        now,
      });
    },

    /** The signer's newest driving licence, without its file. Null when none was sent. */
    async drivingLicence(actor: Actor): Promise<{
      /** Empty until the person gives a name with their licence. */
      name: string;
      reviewStatus: DocumentRecordView["reviewStatus"];
      reviewReason: string;
      vehicleTypes: VehicleType[];
      expiresAt: Date;
    } | null> {
      const papers = await stores.documents.listForOwners([actor.userId]);
      const licences = papers
        .filter((paper) => paper.ownerType === "user" && paper.type === "driving_licence")
        .sort((left, right) => right.expiresAt.getTime() - left.expiresAt.getTime());
      // A rejected one shows only when it is all there is.
      const newest =
        licences.find((paper) => paper.reviewStatus !== "rejected") ?? licences[0];
      if (!newest) return null;
      return {
        name: await nameOf(stores, actor.userId),
        reviewStatus: newest.reviewStatus,
        reviewReason: newest.reviewReason,
        vehicleTypes: newest.vehicleTypes,
        expiresAt: newest.expiresAt,
      };
    },

    async addPartnerDocument(
      actor: Actor,
      input: DocumentInput,
      now: Date,
    ): Promise<DocumentRecordView> {
      const partner = await requireApprovedPartner(stores, actor);
      if (input.type === "rental_licence") {
        return saveDocument(stores, {
          ownerType: "partner",
          ownerId: partner.id,
          type: input.type,
          fileKey: input.fileKey,
          expiresAt: input.expiresAt,
          vehicleTypes: [],
          consentPurpose: input.consentPurpose ?? "",
          now,
        });
      }
      if (!VEHICLE_PAPERS.has(input.type) || !input.vehicleId) {
        throw new HttpError(400, "Choose a vehicle paper and the vehicle it belongs to");
      }
      const vehicle = await stores.vehicles.findById(input.vehicleId);
      if (!vehicle || vehicle.partnerId !== partner.id)
        throw new HttpError(403, "Forbidden");
      return saveDocument(stores, {
        ownerType: "vehicle",
        ownerId: vehicle.id,
        type: input.type,
        fileKey: input.fileKey,
        expiresAt: input.expiresAt,
        vehicleTypes: [],
        consentPurpose: "",
        now,
      });
    },

    async review(
      actor: Actor,
      target: { kind: "user" | "partner" | "vehicle" | "document"; id: string },
      decision: "approve" | "reject",
      reason: string,
      now: Date,
    ): Promise<void> {
      if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
      const status = decision === "approve" ? "approved" : "rejected";
      if (target.kind === "user") {
        const user = await requireUser(stores, target.id);
        if (user.role === "admin") throw new HttpError(403, "Forbidden");
        await stores.users.setVerification(target.id, status, reason);
      } else if (target.kind === "partner") {
        const partner = await stores.partners.findById(target.id);
        if (!partner) throw new HttpError(404, "Partner not found");
        if (partner.verificationStatus === "suspended") {
          throw new HttpError(409, "A suspended partner is not reviewed here");
        }
        await stores.partners.setVerification(target.id, status, reason);
      } else if (target.kind === "vehicle") {
        const vehicle = await stores.vehicles.findById(target.id);
        if (!vehicle) throw new HttpError(404, "Vehicle not found");
        await stores.vehicles.setReview(target.id, status, reason);
      } else {
        const document = await stores.documents.findById(target.id);
        if (!document) throw new HttpError(404, "Document not found");
        await stores.documents.setReview(target.id, status, reason);
        if (decision === "approve") await relistIfReady(stores, document, now);
      }
      await stores.audits.insert({
        actorId: actor.userId,
        action: `${target.kind}.${decision}`,
        targetType: target.kind,
        targetId: target.id,
        at: now,
        reason,
      });
    },

    /** An admin opens one of a new dealer's sign-up papers. Every look is logged. */
    async accessShopPaper(
      actor: Actor,
      partnerId: string,
      paper: ShopPaper,
      now: Date,
    ): Promise<string> {
      if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
      const partner = await stores.partners.findById(partnerId);
      const key =
        paper === "tradeLicence"
          ? partner?.tradeLicenceKey
          : paper === "aadhaar"
            ? partner?.aadhaarKey
            : partner?.gstKey;
      if (!partner || !key) throw new HttpError(404, "Paper not found");
      await stores.audits.insert({
        actorId: actor.userId,
        action: "document.access",
        targetType: "partner",
        targetId: partner.id,
        at: now,
        reason: `Admin review: ${paper}`,
      });
      return key;
    },

    async accessDocument(actor: Actor, documentId: string, now: Date): Promise<string> {
      const document = await stores.documents.findById(documentId);
      if (!document) throw new HttpError(404, "Document not found");
      if (actor.role !== "admin") {
        const ownerUserId = await documentOwnerUserId(stores, document);
        if (ownerUserId !== actor.userId) throw new HttpError(403, "Forbidden");
      }
      await stores.audits.insert({
        actorId: actor.userId,
        action: "document.access",
        targetType: "document",
        targetId: document.id,
        at: now,
        reason: actor.role === "admin" ? "Admin review" : "Owner view",
      });
      return document.fileKey;
    },

    async shop(actor: Actor) {
      // Reading the desk works while waiting, so the dealer can see where their shop stands.
      const partner = await requirePartner(stores, actor);
      const [vehicles, pickups] = await Promise.all([
        stores.vehicles.listForPartner(partner.id),
        stores.pickups.listForPartner(partner.id),
      ]);
      const ownerIds = [partner.id, ...vehicles.map((vehicle) => vehicle.id)];
      const [documents, blocks] = await Promise.all([
        stores.documents.listForOwners(ownerIds),
        stores.blocks.listForVehicles(vehicles.map((vehicle) => vehicle.id)),
      ]);
      return {
        partnerId: partner.id,
        shopName: partner.shopName,
        shopStatus: partner.verificationStatus,
        shopPhotoKey: partner.shopPhotoKey ?? "",
        vehicles,
        pickups,
        documents,
        blocks,
      };
    },

    async updateShopPhoto(actor: Actor, photoKey: string): Promise<void> {
      const partner = await requireApprovedPartner(stores, actor);
      await stores.partners.setShopPhoto(partner.id, photoKey);
    },

    async queue(actor: Actor) {
      if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
      const [users, partners, documents, vehicles, audits] = await Promise.all([
        stores.users.listPending(),
        stores.partners.listPending(),
        stores.documents.listPending(),
        stores.vehicles.list(),
        stores.audits.recent(50),
      ]);
      return {
        users: users.map((user) => ({
          id: user.id,
          name: user.name,
          phone: user.phone,
          role: user.role,
        })),
        partners: partners.map((partner) => ({
          id: partner.id,
          shopName: partner.shopName,
          // Which papers were uploaded. The admin opens each one through a short-lived link.
          papers: {
            tradeLicence: Boolean(partner.tradeLicenceKey),
            aadhaar: Boolean(partner.aadhaarKey),
            gst: Boolean(partner.gstKey),
          },
        })),
        documents: documents.map((document) => ({
          id: document.id,
          type: document.type,
          ownerType: document.ownerType,
          ownerId: document.ownerId,
          expiresAt: document.expiresAt,
        })),
        pendingVehicles: vehicles
          .filter((vehicle) => vehicle.status === "pending_review")
          .map((vehicle) => ({
            id: vehicle.id,
            brand: vehicle.brand,
            model: vehicle.model,
            registrationNumber: vehicle.registrationNumber,
          })),
        vehicles: vehicles.map((vehicle) => ({
          id: vehicle.id,
          brand: vehicle.brand,
          model: vehicle.model,
        })),
        audits: audits.map((audit) => ({
          action: audit.action,
          targetType: audit.targetType,
          targetId: audit.targetId,
          at: audit.at,
          reason: audit.reason,
          actorId: audit.actorId,
        })),
      };
    },

    async partnerIdFor(userId: string): Promise<string | null> {
      const partner = await stores.partners.findByUserId(userId);
      return partner?.id ?? null;
    },

    async dropLicences(userId: string): Promise<string[]> {
      const partner = await stores.partners.findByUserId(userId);
      const documents = await stores.documents.list();
      const mine = documents.filter((document) => {
        if (document.type !== "driving_licence" && document.type !== "rental_licence") {
          return false;
        }
        if (document.ownerType === "user" && document.ownerId === userId) return true;
        return (
          partner !== null &&
          document.ownerType === "partner" &&
          document.ownerId === partner.id
        );
      });
      for (const document of mine) await stores.documents.remove(document.id);
      if (partner) {
        const vehicles = await stores.vehicles.listForPartner(partner.id);
        for (const vehicle of vehicles) {
          if (vehicle.listed) await stores.vehicles.setListed(vehicle.id, false);
        }
      }
      return mine.map((document) => document.fileKey);
    },

    async logPhotoAccess(actor: Actor, fileKey: string, now: Date): Promise<void> {
      if (actor.role !== "admin") throw new HttpError(403, "Forbidden");
      if (!fileKey.startsWith("documents/") || fileKey.includes("..")) {
        throw new HttpError(400, "Photos must be private uploads");
      }
      await stores.audits.insert({
        actorId: actor.userId,
        action: "photo.access",
        targetType: "photo",
        targetId: fileKey,
        at: now,
        reason: "Admin review",
      });
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;

async function saveDocument(
  stores: CatalogStores,
  input: {
    ownerType: DocumentRecordView["ownerType"];
    ownerId: string;
    type: string;
    fileKey: string;
    expiresAt: Date;
    vehicleTypes: VehicleType[];
    consentPurpose: string;
    now: Date;
  },
): Promise<DocumentRecordView> {
  if (input.expiresAt <= input.now) {
    throw new HttpError(400, "The document must expire in the future");
  }
  const licence = input.type === "driving_licence" || input.type === "rental_licence";
  if (
    input.type === "driving_licence" &&
    input.consentPurpose !== DRIVING_LICENCE_CONSENT
  ) {
    throw new HttpError(400, "Licence documents need recorded consent");
  }
  if (
    input.type === "rental_licence" &&
    input.consentPurpose !== RENTAL_LICENCE_CONSENT
  ) {
    throw new HttpError(400, "Licence documents need recorded consent");
  }
  if (input.type === "driving_licence" && input.vehicleTypes.length === 0) {
    throw new HttpError(400, "A driving licence needs the vehicle types it covers");
  }
  return stores.documents.insert({
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    type: input.type,
    fileKey: input.fileKey,
    expiresAt: input.expiresAt,
    reviewStatus: "pending",
    reviewReason: "",
    vehicleTypes: input.vehicleTypes,
    consentGivenAt: licence ? input.now : null,
    consentPurpose: licence ? input.consentPurpose : "",
    warningsSent: [],
  });
}

async function relistIfReady(
  stores: CatalogStores,
  document: DocumentRecordView,
  now: Date,
): Promise<void> {
  const papers = await stores.documents.listApproved();
  const approved = papers.map((paper) => ({
    id: paper.id,
    ownerUserId: "",
    type: paper.type,
    expiresAt: paper.expiresAt,
    reviewStatus: paper.reviewStatus,
    warningsSent: paper.warningsSent,
    vehicleId: paper.ownerType === "vehicle" ? paper.ownerId : undefined,
    partnerId: paper.ownerType === "partner" ? paper.ownerId : undefined,
  }));
  const vehicles =
    document.ownerType === "vehicle"
      ? [await stores.vehicles.findById(document.ownerId)].filter((item) => item !== null)
      : [];
  const partnerVehicles =
    document.ownerType === "partner"
      ? await vehiclesForPartner(stores, document.ownerId)
      : vehicles;
  for (const vehicle of partnerVehicles) {
    if (
      shouldRelist({
        vehicleId: vehicle.id,
        partnerId: vehicle.partnerId,
        papers: approved,
        now,
      })
    ) {
      await stores.vehicles.setListed(vehicle.id, true);
    }
  }
}

async function vehiclesForPartner(
  stores: CatalogStores,
  partnerId: string,
): Promise<VehicleRecord[]> {
  const approved = await stores.documents.listApproved();
  const ids = new Set(
    approved
      .filter((paper) => paper.ownerType === "vehicle")
      .map((paper) => paper.ownerId),
  );
  const vehicles: VehicleRecord[] = [];
  for (const id of ids) {
    const vehicle = await stores.vehicles.findById(id);
    if (vehicle?.partnerId === partnerId) vehicles.push(vehicle);
  }
  return vehicles;
}

async function documentOwnerUserId(
  stores: CatalogStores,
  document: DocumentRecordView,
): Promise<string> {
  if (document.ownerType === "user") return document.ownerId;
  if (document.ownerType === "partner") {
    const partner = await stores.partners.findById(document.ownerId);
    return partner?.userId ?? "";
  }
  const vehicle = await stores.vehicles.findById(document.ownerId);
  if (!vehicle) return "";
  const partner = await stores.partners.findById(vehicle.partnerId);
  return partner?.userId ?? "";
}

async function requireUser(stores: CatalogStores, id: string): Promise<CatalogUser> {
  const user = await stores.users.find(id);
  if (!user) throw new HttpError(404, "User not found");
  return user;
}

async function requirePartner(
  stores: CatalogStores,
  actor: Actor,
): Promise<PartnerRecord> {
  if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
  const partner = await stores.partners.findByUserId(actor.userId);
  if (!partner || partner.userId !== actor.userId) throw new HttpError(403, "Forbidden");
  return partner;
}

/** Changes to a shop wait until an admin has approved it. */
async function requireApprovedPartner(
  stores: CatalogStores,
  actor: Actor,
): Promise<PartnerRecord> {
  const partner = await requirePartner(stores, actor);
  if (partner.verificationStatus === "pending") {
    throw new HttpError(403, "Your shop is waiting for approval");
  }
  if (partner.verificationStatus !== "approved") {
    throw new HttpError(403, "Your shop is not approved");
  }
  return partner;
}

function assertVehicleType(type: VehicleType, carsEnabled: boolean): void {
  if (type === "car" && !carsEnabled)
    throw new HttpError(400, "Cars are not available yet");
  if (
    !carsEnabled &&
    !LAUNCH_VEHICLE_TYPES.includes(type as (typeof LAUNCH_VEHICLE_TYPES)[number])
  ) {
    throw new HttpError(400, "Cars are not available yet");
  }
}

function assertOwnPhotos(actor: Actor, photos: string[]): void {
  const prefix = `photos/${actor.userId}/`;
  if (
    photos.length === 0 ||
    photos.some((key) => !key.startsWith(prefix) || key.includes(".."))
  ) {
    throw new HttpError(400, "Add a photo uploaded for this account");
  }
}

async function assertOwnPickup(
  stores: CatalogStores,
  partnerId: string,
  pickupPointId: string,
): Promise<void> {
  const point = await stores.pickups.findById(pickupPointId);
  if (!point || point.partnerId !== partnerId) throw new HttpError(403, "Forbidden");
}

/** The account name, or empty while it is still the "Customer" a new account starts with. */
async function nameOf(stores: CatalogStores, userId: string): Promise<string> {
  const name = (await stores.users.find(userId))?.name?.trim() ?? "";
  return name === "Customer" || name === "Deleted" ? "" : name;
}
