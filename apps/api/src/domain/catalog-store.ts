import type { Role, VehicleType } from "@drivekhom/shared";

export type OpeningHour = {
  day: number;
  closed: boolean;
  opens?: string;
  closes?: string;
};

export type CatalogUser = {
  id: string;
  role: Role;
  verificationStatus: "pending" | "approved" | "rejected";
  reviewReason: string;
  /** The person's name. New accounts are called Customer until they give one. */
  name?: string;
};

export type PartnerRecord = {
  id: string;
  userId: string;
  shopName: string;
  verificationStatus: "pending" | "approved" | "rejected" | "suspended";
  reviewReason: string;
  warningCount: number;
  shopPhotoKey?: string;
  /** Private file keys of the papers the dealer uploaded at sign-up, for the admin's check. */
  tradeLicenceKey?: string;
  aadhaarKey?: string;
  gstKey?: string;
};

export type ShopPapers = {
  tradeLicenceKey: string;
  aadhaarKey: string;
  gstKey?: string;
};

export const SHOP_PAPERS = ["tradeLicence", "aadhaar", "gst"] as const;
export type ShopPaper = (typeof SHOP_PAPERS)[number];

export type PickupRecord = {
  id: string;
  partnerId: string;
  name: string;
  address: string;
  longitude: number;
  latitude: number;
  openingHours: OpeningHour[];
  /** The shop's ride rules, written by the dealer. */
  rules?: string[];
};

export type VehicleRecord = {
  id: string;
  partnerId: string;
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
  fuelRule: "full_to_full" | "same_level";
  status: "pending_review" | "approved" | "rejected" | "inactive";
  reviewReason: string;
  listed: boolean;
};

export type DocumentRecordView = {
  id: string;
  ownerType: "user" | "partner" | "vehicle";
  ownerId: string;
  type: string;
  fileKey: string;
  expiresAt: Date;
  reviewStatus: "pending" | "approved" | "rejected";
  reviewReason: string;
  vehicleTypes: VehicleType[];
  consentGivenAt: Date | null;
  consentPurpose: string;
  warningsSent: number[];
};

export type BlockRecord = {
  id: string;
  vehicleId: string;
  from: Date;
  to: Date;
};

export type AuditRecord = {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  at: Date;
  reason: string;
};

export type CatalogStores = {
  users: {
    find(id: string): Promise<CatalogUser | null>;
    setRole(id: string, role: Role): Promise<void>;
    setName(id: string, name: string): Promise<void>;
    setVerification(
      id: string,
      status: CatalogUser["verificationStatus"],
      reason: string,
    ): Promise<void>;
    listPending(): Promise<(CatalogUser & { name: string; phone: string })[]>;
  };
  partners: {
    insert(input: Omit<PartnerRecord, "id">): Promise<PartnerRecord>;
    findById(id: string): Promise<PartnerRecord | null>;
    findByUserId(userId: string): Promise<PartnerRecord | null>;
    setVerification(
      id: string,
      status: "approved" | "rejected",
      reason: string,
    ): Promise<void>;
    setShopPhoto(id: string, photoKey: string): Promise<void>;
    listPending(): Promise<PartnerRecord[]>;
  };
  pickups: {
    insert(input: Omit<PickupRecord, "id">): Promise<PickupRecord>;
    update(id: string, input: Omit<PickupRecord, "id" | "partnerId">): Promise<void>;
    findById(id: string): Promise<PickupRecord | null>;
    listForPartner(partnerId: string): Promise<PickupRecord[]>;
  };
  vehicles: {
    insert(input: Omit<VehicleRecord, "id">): Promise<VehicleRecord>;
    update(id: string, input: Omit<VehicleRecord, "id" | "partnerId">): Promise<void>;
    findById(id: string): Promise<VehicleRecord | null>;
    list(): Promise<VehicleRecord[]>;
    listForPartner(partnerId: string): Promise<VehicleRecord[]>;
    setReview(id: string, status: "approved" | "rejected", reason: string): Promise<void>;
    setListed(id: string, listed: boolean): Promise<void>;
  };
  documents: {
    insert(input: Omit<DocumentRecordView, "id">): Promise<DocumentRecordView>;
    findById(id: string): Promise<DocumentRecordView | null>;
    setReview(id: string, status: "approved" | "rejected", reason: string): Promise<void>;
    listApproved(): Promise<DocumentRecordView[]>;
    listForOwners(ownerIds: readonly string[]): Promise<DocumentRecordView[]>;
    listPending(): Promise<DocumentRecordView[]>;
    list(): Promise<DocumentRecordView[]>;
    remove(id: string): Promise<void>;
    markWarned(id: string, warnDay: number): Promise<void>;
  };
  blocks: {
    insert(input: Omit<BlockRecord, "id">): Promise<BlockRecord>;
    findById(id: string): Promise<BlockRecord | null>;
    overlaps(vehicleId: string, from: Date, to: Date, now: Date): Promise<boolean>;
    listForVehicles(vehicleIds: readonly string[]): Promise<BlockRecord[]>;
    delete(id: string): Promise<void>;
  };
  audits: {
    insert(record: AuditRecord): Promise<void>;
    recent(limit: number): Promise<AuditRecord[]>;
  };
  notifications: {
    insert(input: { userId: string; title: string; body: string }): Promise<void>;
  };
};
