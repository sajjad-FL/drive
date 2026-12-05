import { randomBytes } from "node:crypto";
import { HttpError } from "../http/errors.js";
import type {
  AuditRecord,
  BlockRecord,
  CatalogStores,
  CatalogUser,
  DocumentRecordView,
  PartnerRecord,
  PickupRecord,
  VehicleRecord,
} from "./catalog-store.js";

function objectId(): string {
  return randomBytes(12).toString("hex");
}

export class MemoryCatalog implements CatalogStores {
  users: CatalogStores["users"];
  partners: CatalogStores["partners"];
  pickups: CatalogStores["pickups"];
  vehicles: CatalogStores["vehicles"];
  documents: CatalogStores["documents"];
  blocks: CatalogStores["blocks"];
  audits: CatalogStores["audits"];
  notifications: CatalogStores["notifications"];
  readonly auditLog: AuditRecord[] = [];
  readonly notificationLog: { userId: string; title: string; body: string }[] = [];

  private userRows: CatalogUser[] = [];
  private partnerRows: PartnerRecord[] = [];
  private pickupRows: PickupRecord[] = [];
  private vehicleRows: VehicleRecord[] = [];
  private documentRows: DocumentRecordView[] = [];
  private blockRows: BlockRecord[] = [];

  constructor() {
    this.users = {
      find: async (id) => this.userRows.find((row) => row.id === id) ?? null,
      setRole: async (id, role) => {
        const row = this.userRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "User not found");
        row.role = role;
      },
      setName: async (id, name) => {
        // This store knows only the users a test added; sign-ups live in the auth store.
        const row = this.userRows.find((item) => item.id === id);
        if (row) row.name = name;
      },
      setVerification: async (id, status, reason) => {
        const row = this.userRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "User not found");
        row.verificationStatus = status;
        row.reviewReason = reason;
      },
      listPending: async () =>
        this.userRows
          .filter((row) => row.verificationStatus === "pending")
          .map((row) => ({ ...row, name: "", phone: "" })),
    };
    this.partners = {
      insert: async (input) => {
        if (this.partnerRows.some((row) => row.userId === input.userId)) {
          throw new HttpError(409, "This account is already a partner");
        }
        const row = { ...input, id: objectId() };
        this.partnerRows.push(row);
        return row;
      },
      findById: async (id) => this.partnerRows.find((row) => row.id === id) ?? null,
      findByUserId: async (userId) =>
        this.partnerRows.find((row) => row.userId === userId) ?? null,
      setVerification: async (id, status, reason) => {
        const row = this.partnerRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "Partner not found");
        row.verificationStatus = status;
        row.reviewReason = reason;
      },
      setShopPhoto: async (id, photoKey) => {
        const row = this.partnerRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "Partner not found");
        row.shopPhotoKey = photoKey;
      },
      listPending: async () =>
        this.partnerRows.filter((row) => row.verificationStatus === "pending"),
    };
    this.pickups = {
      insert: async (input) => {
        const row = {
          ...input,
          openingHours: input.openingHours.map((hour) => ({ ...hour })),
          id: objectId(),
        };
        this.pickupRows.push(row);
        return row;
      },
      update: async (id, input) => {
        const index = this.pickupRows.findIndex((row) => row.id === id);
        const current = this.pickupRows[index];
        if (!current) throw new HttpError(404, "Pickup point not found");
        this.pickupRows[index] = { ...current, ...input };
      },
      findById: async (id) => this.pickupRows.find((row) => row.id === id) ?? null,
      listForPartner: async (partnerId) =>
        this.pickupRows.filter((row) => row.partnerId === partnerId),
    };
    this.vehicles = {
      insert: async (input) => {
        if (
          this.vehicleRows.some(
            (row) => row.registrationNumber === input.registrationNumber,
          )
        ) {
          throw new HttpError(409, "That registration number is already listed");
        }
        const row = { ...input, photos: [...input.photos], id: objectId() };
        this.vehicleRows.push(row);
        return row;
      },
      update: async (id, input) => {
        const index = this.vehicleRows.findIndex((row) => row.id === id);
        const current = this.vehicleRows[index];
        if (!current) throw new HttpError(404, "Vehicle not found");
        if (
          this.vehicleRows.some(
            (row) => row.id !== id && row.registrationNumber === input.registrationNumber,
          )
        ) {
          throw new HttpError(409, "That registration number is already listed");
        }
        this.vehicleRows[index] = { ...current, ...input, photos: [...input.photos] };
      },
      findById: async (id) => this.vehicleRows.find((row) => row.id === id) ?? null,
      list: async () =>
        this.vehicleRows.map((row) => ({ ...row, photos: [...row.photos] })),
      listForPartner: async (partnerId) =>
        this.vehicleRows
          .filter((row) => row.partnerId === partnerId)
          .map((row) => ({ ...row, photos: [...row.photos] })),
      setReview: async (id, status, reason) => {
        const row = this.vehicleRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "Vehicle not found");
        row.status = status;
        row.reviewReason = reason;
      },
      setListed: async (id, listed) => {
        const row = this.vehicleRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "Vehicle not found");
        row.listed = listed;
      },
    };
    this.documents = {
      insert: async (input) => {
        const row = {
          ...input,
          vehicleTypes: [...input.vehicleTypes],
          warningsSent: [],
          id: objectId(),
        };
        this.documentRows.push(row);
        return row;
      },
      findById: async (id) => this.documentRows.find((row) => row.id === id) ?? null,
      setReview: async (id, status, reason) => {
        const row = this.documentRows.find((item) => item.id === id);
        if (!row) throw new HttpError(404, "Document not found");
        row.reviewStatus = status;
        row.reviewReason = reason;
      },
      listApproved: async () =>
        this.documentRows.filter((row) => row.reviewStatus === "approved"),
      listForOwners: async (ownerIds) => {
        const ids = new Set(ownerIds);
        return this.documentRows.filter((row) => ids.has(row.ownerId));
      },
      listPending: async () =>
        this.documentRows.filter((row) => row.reviewStatus === "pending"),
      list: async () => this.documentRows.map((row) => ({ ...row })),
      remove: async (id) => {
        this.documentRows = this.documentRows.filter((row) => row.id !== id);
      },
      markWarned: async (id, warnDay) => {
        const row = this.documentRows.find((item) => item.id === id);
        if (!row || row.warningsSent.includes(warnDay)) return;
        row.warningsSent.push(warnDay);
      },
    };
    this.blocks = {
      insert: async (input) => {
        const row = { ...input, id: objectId() };
        this.blockRows.push(row);
        return row;
      },
      findById: async (id) => this.blockRows.find((row) => row.id === id) ?? null,
      overlaps: async (vehicleId, from, to) =>
        this.blockRows.some(
          (row) => row.vehicleId === vehicleId && row.from < to && from < row.to,
        ),
      listForVehicles: async (vehicleIds) => {
        const ids = new Set(vehicleIds);
        return this.blockRows.filter((row) => ids.has(row.vehicleId));
      },
      delete: async (id) => {
        this.blockRows = this.blockRows.filter((row) => row.id !== id);
      },
    };
    this.audits = {
      insert: async (record) => {
        this.auditLog.push(record);
      },
      recent: async (limit) => this.auditLog.slice(-limit).reverse(),
    };
    this.notifications = {
      insert: async (input) => {
        this.notificationLog.push(input);
      },
    };
  }

  addUser(user: CatalogUser): void {
    this.userRows.push(user);
  }
}
