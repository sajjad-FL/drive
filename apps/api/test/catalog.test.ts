import request from "supertest";
import { describe, expect, it } from "vitest";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { createCatalogService } from "../src/domain/catalog.js";
import { MemoryCatalog } from "../src/domain/catalog-memory.js";
import { applyExpiry, purgeIdDocuments } from "../src/domain/expiry-job.js";
import { Settings, initialSettings } from "../src/models/system.js";
import { DRIVING_LICENCE_CONSENT, RENTAL_LICENCE_CONSENT } from "@drivekhom/shared";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import type { Actor } from "../src/auth/service.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv(testEnv);
const now = new Date("2026-06-01T00:00:00.000Z");

function customer(id = "customer-1"): Actor {
  return { userId: id, role: "customer", phone: "+919100000001" };
}

function partnerActor(id = "partner-user"): Actor {
  return { userId: id, role: "partner", phone: "+919100000002" };
}

function vehicleInput(pickupPointId: string, userId: string) {
  return {
    pickupPointId,
    type: "scooter" as const,
    brand: "Honda",
    model: "Activa",
    registrationNumber: "AS16T1001",
    photos: [`photos/${userId}/activa.jpg`],
    pricePerHourPaise: 5000,
    pricePerDayPaise: 40000,
    pricePerWeekPaise: 200000,
    depositPaise: 100000,
    includedKmPerDay: 80,
    extraKmRatePaise: 300,
    lateFeePerHourPaise: 2000,
    fuelRule: "full_to_full" as const,
  };
}

describe("partner catalogue", () => {
  it("registers a customer as a partner once", async () => {
    const memory = new MemoryCatalog();
    memory.addUser({
      id: "customer-1",
      role: "customer",
      verificationStatus: "pending",
      reviewReason: "",
    });
    const catalog = createCatalogService(memory);
    const partner = await catalog.registerPartner(customer(), "Rama Motors");
    expect(partner.verificationStatus).toBe("pending");
    expect((await memory.users.find("customer-1"))?.role).toBe("partner");
    await expect(
      catalog.registerPartner(partnerActor("customer-1"), "Again"),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(
      catalog.registerPartner(
        { userId: "admin-1", role: "admin", phone: "+919100000009" },
        "Nope",
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("lists the verification queue for an admin only", async () => {
    const memory = new MemoryCatalog();
    memory.addUser({
      id: "customer-1",
      role: "customer",
      verificationStatus: "pending",
      reviewReason: "",
    });
    const catalog = createCatalogService(memory);
    const partner = await catalog.registerPartner(customer(), "Rama Motors", {
      tradeLicenceKey: "documents/customer-1/trade.jpg",
      aadhaarKey: "documents/customer-1/aadhaar.jpg",
    });
    const admin = { userId: "admin-1", role: "admin" as const, phone: "+919100000009" };
    const queue = await catalog.queue(admin);
    expect(queue.partners.map((row) => row.id)).toContain(partner.id);
    // The queue says which papers came in; the files open only through the logged link.
    expect(queue.partners.find((row) => row.id === partner.id)).toMatchObject({
      papers: { tradeLicence: true, aadhaar: true, gst: false },
    });
    expect(JSON.stringify(queue)).not.toContain("documents/customer-1");
    const now = new Date("2026-12-06T10:00:00.000Z");
    expect(await catalog.accessShopPaper(admin, partner.id, "aadhaar", now)).toBe(
      "documents/customer-1/aadhaar.jpg",
    );
    expect(memory.auditLog.at(-1)).toMatchObject({ action: "document.access", actorId: "admin-1" });
    await expect(catalog.accessShopPaper(admin, partner.id, "gst", now)).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(
      catalog.accessShopPaper(customer(), partner.id, "aadhaar", now),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(queue.users.map((row) => row.id)).toContain("customer-1");
    await expect(catalog.queue(customer())).rejects.toMatchObject({ statusCode: 403 });
  });

  it("keeps the shop's own ride rules with its pickup point", async () => {
    const { catalog, owner } = await twoPartners();
    const point = await catalog.addPickupPoint(owner, {
      name: "Shop",
      address: "JD Road",
      longitude: 90.27,
      latitude: 26.4,
      openingHours: [{ day: 1, closed: false, opens: "09:00", closes: "20:00" }],
      rules: ["Helmet on at all times."],
    });
    expect(point.rules).toEqual(["Helmet on at all times."]);
    const changed = await catalog.updatePickupPoint(owner, point.id, {
      name: "Shop",
      address: "JD Road",
      longitude: 90.27,
      latitude: 26.4,
      openingHours: [{ day: 1, closed: false, opens: "09:00", closes: "20:00" }],
      rules: ["Helmet on at all times.", "Return it washed."],
    });
    expect(changed.rules).toEqual(["Helmet on at all times.", "Return it washed."]);
  });

  it("lets only a partner update their own shop photo", async () => {
    const { catalog, memory, owner, other } = await twoPartners();
    const photoKey = `photos/${owner.userId}/shop.jpg`;

    await catalog.updateShopPhoto(owner, photoKey);

    expect((await catalog.shop(owner)).shopPhotoKey).toBe(photoKey);
    expect(
      (await memory.partners.findByUserId(other.userId))?.shopPhotoKey,
    ).toBeUndefined();
    await expect(catalog.updateShopPhoto(customer(), photoKey)).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(
      catalog.updateShopPhoto(
        { userId: "admin-1", role: "admin", phone: "+919100000009" },
        photoKey,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("lets a partner edit only their own pickup point, vehicle, and calendar", async () => {
    const { catalog, owner, other } = await twoPartners();
    const settings = new Settings(initialSettings);
    const point = await catalog.addPickupPoint(owner, {
      name: "Shop",
      address: "JD Road",
      longitude: 90.27,
      latitude: 26.4,
      openingHours: [{ day: 1, closed: false, opens: "09:00", closes: "20:00" }],
    });
    await expect(
      catalog.updatePickupPoint(other, point.id, {
        name: "Taken",
        address: "JD Road",
        longitude: 90.27,
        latitude: 26.4,
        openingHours: [{ day: 1, closed: true }],
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const vehicle = await catalog.createVehicle(
      owner,
      vehicleInput(point.id, owner.userId),
      settings.carsEnabled,
    );
    // No per-vehicle review: the dealer is approved once.
    expect(vehicle.status).toBe("approved");
    await expect(
      catalog.createVehicle(
        owner,
        {
          ...vehicleInput(point.id, owner.userId),
          type: "car",
          registrationNumber: "AS16C1001",
        },
        false,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    const allowed = await catalog.createVehicle(
      owner,
      {
        ...vehicleInput(point.id, owner.userId),
        type: "car",
        registrationNumber: "AS16C1002",
      },
      settings.carsEnabled,
    );
    expect(allowed.type).toBe("car");

    const edited = await catalog.updateVehicle(
      owner,
      vehicle.id,
      {
        ...vehicleInput(point.id, owner.userId),
        model: "Dio",
        registrationNumber: "AS16T1001",
      },
      settings.carsEnabled,
    );
    expect(edited.model).toBe("Dio");
    expect(edited.status).toBe("approved");
    await expect(
      catalog.updateVehicle(
        other,
        vehicle.id,
        vehicleInput(point.id, other.userId),
        settings.carsEnabled,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });

    const block = await catalog.addBlock(
      owner,
      vehicle.id,
      new Date("2026-07-01T04:00:00.000Z"),
      new Date("2026-07-03T04:00:00.000Z"),
      now,
    );
    await expect(
      catalog.addBlock(
        owner,
        vehicle.id,
        new Date("2026-07-02T04:00:00.000Z"),
        new Date("2026-07-04T04:00:00.000Z"),
        now,
      ),
    ).rejects.toMatchObject({ statusCode: 409 });
    await expect(catalog.removeBlock(other, vehicle.id, block.id)).rejects.toMatchObject({
      statusCode: 403,
    });
    await catalog.removeBlock(owner, vehicle.id, block.id);
  });

  it("stores a driving licence only with consent and covered vehicle types", async () => {
    const memory = new MemoryCatalog();
    memory.addUser({
      id: "customer-1",
      role: "customer",
      verificationStatus: "approved",
      reviewReason: "",
      name: "Customer",
    });
    const catalog = createCatalogService(memory);
    const saved = await catalog.addDrivingLicence(
      customer(),
      {
        type: "driving_licence",
        fileKey: "documents/customer-1/licence.jpg",
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        vehicleTypes: ["scooter"],
        consentPurpose: DRIVING_LICENCE_CONSENT,
        fullName: "  Riya Das ",
      },
      now,
    );
    expect(saved.consentGivenAt).toEqual(now);
    expect(saved.reviewStatus).toBe("pending");
    expect(await catalog.drivingLicence(customer("customer-2"))).toBeNull();
    // The account page reads the status, never the file.
    // The name on the licence becomes the account name.
    expect((await memory.users.find("customer-1"))?.name).toBe("Riya Das");
    expect(await catalog.drivingLicence(customer())).toEqual({
      name: "Riya Das",
      reviewStatus: "pending",
      reviewReason: "",
      vehicleTypes: ["scooter"],
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });
    await expect(
      catalog.addDrivingLicence(
        customer(),
        {
          type: "driving_licence",
          fileKey: "documents/customer-1/licence.jpg",
          expiresAt: new Date("2027-01-01T00:00:00.000Z"),
          vehicleTypes: ["scooter"],
          consentPurpose: " ",
        },
        now,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      catalog.addDrivingLicence(
        customer(),
        {
          type: "driving_licence",
          fileKey: "documents/customer-1/licence.jpg",
          expiresAt: new Date("2027-01-01T00:00:00.000Z"),
          vehicleTypes: ["scooter"],
          consentPurpose: "Booking a vehicle",
        },
        now,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("admin review", () => {
  it("records the reason for every approval and rejection", async () => {
    const memory = new MemoryCatalog();
    memory.addUser({
      id: "customer-1",
      role: "customer",
      verificationStatus: "pending",
      reviewReason: "",
    });
    const catalog = createCatalogService(memory);
    const admin: Actor = { userId: "admin-1", role: "admin", phone: "+919100000099" };
    await catalog.review(
      admin,
      { kind: "user", id: "customer-1" },
      "reject",
      "Blurry licence",
      now,
    );
    expect((await memory.users.find("customer-1"))?.verificationStatus).toBe("rejected");
    expect(memory.auditLog).toEqual([
      expect.objectContaining({
        actorId: "admin-1",
        action: "user.reject",
        targetId: "customer-1",
        reason: "Blurry licence",
      }),
    ]);
    await expect(
      catalog.review(
        customer(),
        { kind: "user", id: "customer-1" },
        "approve",
        "No",
        now,
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("logs a document view and refuses a non-owner", async () => {
    const { catalog, memory, owner } = await twoPartners();
    const document = await catalog.addPartnerDocument(
      owner,
      {
        type: "rental_licence",
        fileKey: `documents/${owner.userId}/licence.pdf`,
        expiresAt: new Date("2027-01-01T00:00:00.000Z"),
        vehicleTypes: [],
        consentPurpose: RENTAL_LICENCE_CONSENT,
      },
      now,
    );
    await expect(
      catalog.accessDocument(customer(), document.id, now),
    ).rejects.toMatchObject({
      statusCode: 403,
    });
    const admin: Actor = { userId: "admin-1", role: "admin", phone: "+919100000099" };
    const key = await catalog.accessDocument(admin, document.id, now);
    expect(key).toBe(document.fileKey);
    expect(memory.auditLog.at(-1)).toMatchObject({
      action: "document.access",
      actorId: "admin-1",
    });
  });

  it("lets a shop waiting for approval see its desk but change nothing", async () => {
    const memory = new MemoryCatalog();
    const waiting = partnerActor("waiting-user");
    memory.addUser({
      id: waiting.userId,
      role: "partner",
      verificationStatus: "pending",
      reviewReason: "",
    });
    await memory.partners.insert({
      userId: waiting.userId,
      shopName: "New Wheels",
      verificationStatus: "pending",
      reviewReason: "",
      warningCount: 0,
    });
    const catalog = createCatalogService(memory);
    expect((await catalog.shop(waiting)).shopStatus).toBe("pending");
    await expect(
      catalog.addPickupPoint(waiting, {
        name: "Shop",
        address: "JD Road",
        longitude: 90.27,
        latitude: 26.4,
        openingHours: [{ day: 1, closed: true }],
      }),
    ).rejects.toMatchObject({ statusCode: 403, message: "Your shop is waiting for approval" });
  });

  it("requires a sign-in before partner registration", async () => {
    const stack = testCatalog(env);
    const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);
    const response = await request(app)
      .post("/partners")
      .send({ shopName: "Rama Motors" });
    expect(response.status).toBe(401);
  });
});

describe("document expiry", () => {
  it("warns on the stored days and hides a vehicle after the paper expires", async () => {
    const settings = new Settings(initialSettings);
    const warnDay = settings.documentWarnDays[0];
    if (warnDay === undefined) throw new Error("missing warn day");
    const { catalog, memory, owner } = await twoPartners();
    const point = await catalog.addPickupPoint(owner, {
      name: "Shop",
      address: "JD Road",
      longitude: 90.27,
      latitude: 26.4,
      openingHours: [{ day: 1, closed: true }],
    });
    const vehicle = await catalog.createVehicle(
      owner,
      vehicleInput(point.id, owner.userId),
      settings.carsEnabled,
    );
    const partner = await memory.partners.findByUserId(owner.userId);
    if (!partner) throw new Error("missing partner");
    const expiring = await memory.documents.insert({
      ownerType: "vehicle",
      ownerId: vehicle.id,
      type: "insurance",
      fileKey: "documents/insurance.pdf",
      expiresAt: new Date(Date.UTC(2026, 5, 1 + warnDay, 12)),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: null,
      consentPurpose: "",
      warningsSent: [],
    });
    const first = await applyExpiry(memory, now, settings.documentWarnDays);
    const second = await applyExpiry(memory, now, settings.documentWarnDays);
    expect(first.warnings).toBe(1);
    expect(second.warnings).toBe(0);
    expect(memory.notificationLog[0]?.userId).toBe(owner.userId);
    expect((await memory.documents.findById(expiring.id))?.warningsSent).toContain(
      warnDay,
    );

    const expired = await memory.documents.insert({
      ownerType: "partner",
      ownerId: partner.id,
      type: "rental_licence",
      fileKey: "documents/rental.pdf",
      expiresAt: new Date("2026-05-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: now,
      consentPurpose: "seed",
      warningsSent: [],
    });
    void expired;
    const hidden = await applyExpiry(memory, now, settings.documentWarnDays);
    expect(hidden.hidden).toBe(1);
    expect((await memory.vehicles.findById(vehicle.id))?.listed).toBe(false);
  });

  it("deletes old licences when the owner has no open booking", async () => {
    const days = initialSettings.idDocumentRetentionDays;
    const memory = new MemoryCatalog();
    const storage = new MemoryObjectStorage();
    const old = new Date(now.getTime() - (days + 1) * 86_400_000);
    const fresh = new Date(now.getTime() - (days - 1) * 86_400_000);
    const stale = await memory.documents.insert({
      ownerType: "user",
      ownerId: "user-old",
      type: "driving_licence",
      fileKey: "documents/user-old/licence.jpg",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: ["scooter"],
      consentGivenAt: old,
      consentPurpose: DRIVING_LICENCE_CONSENT,
      warningsSent: [],
    });
    const kept = await memory.documents.insert({
      ownerType: "user",
      ownerId: "user-fresh",
      type: "driving_licence",
      fileKey: "documents/user-fresh/licence.jpg",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: ["scooter"],
      consentGivenAt: fresh,
      consentPurpose: DRIVING_LICENCE_CONSENT,
      warningsSent: [],
    });
    const busy = await memory.documents.insert({
      ownerType: "partner",
      ownerId: "partner-open",
      type: "rental_licence",
      fileKey: "documents/partner-open/licence.pdf",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: old,
      consentPurpose: RENTAL_LICENCE_CONSENT,
      warningsSent: [],
    });
    const paper = await memory.documents.insert({
      ownerType: "vehicle",
      ownerId: "vehicle-1",
      type: "rc",
      fileKey: "documents/vehicle-1/rc.pdf",
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
      reviewStatus: "approved",
      reviewReason: "",
      vehicleTypes: [],
      consentGivenAt: old,
      consentPurpose: "",
      warningsSent: [],
    });
    await storage.write(
      "private",
      stale.fileKey,
      Buffer.from("%PDF-"),
      "application/pdf",
    );
    await storage.write(
      "private",
      paper.fileKey,
      Buffer.from("%PDF-"),
      "application/pdf",
    );
    const removed = await purgeIdDocuments(
      memory,
      now,
      days,
      new Set(["partner-open"]),
      (key) => storage.remove("private", key),
    );
    expect(removed).toBe(1);
    expect(await memory.documents.findById(stale.id)).toBeNull();
    expect(await storage.head("private", stale.fileKey)).toBeNull();
    expect(await memory.documents.findById(kept.id)).not.toBeNull();
    expect(await memory.documents.findById(busy.id)).not.toBeNull();
    expect(await memory.documents.findById(paper.id)).not.toBeNull();
    expect(await storage.head("private", paper.fileKey)).not.toBeNull();
  });
});

async function twoPartners() {
  const memory = new MemoryCatalog();
  const owner = partnerActor("owner-user");
  const other = partnerActor("other-user");
  memory.addUser({
    id: owner.userId,
    role: "partner",
    verificationStatus: "approved",
    reviewReason: "",
  });
  memory.addUser({
    id: other.userId,
    role: "partner",
    verificationStatus: "approved",
    reviewReason: "",
  });
  const catalog = createCatalogService(memory);
  await memory.partners.insert({
    userId: owner.userId,
    shopName: "Rama Motors",
    verificationStatus: "approved",
    reviewReason: "",
    warningCount: 0,
  });
  await memory.partners.insert({
    userId: other.userId,
    shopName: "Boro Auto",
    verificationStatus: "approved",
    reviewReason: "",
    warningCount: 0,
  });
  return { catalog, memory, owner, other };
}
