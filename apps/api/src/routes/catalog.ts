import { Router, type Response } from "express";
import { z } from "zod";
import {
  DRIVING_LICENCE_CONSENT,
  RENTAL_LICENCE_CONSENT,
  paiseSchema,
  photoKeySchema,
  vehicleTypeSchema,
} from "@drivekhom/shared";
import type { Actor } from "../auth/service.js";
import type { CatalogService } from "../domain/catalog.js";
import { SHOP_PAPERS, type OpeningHour, type ShopPaper } from "../domain/catalog-store.js";
import { createGuards } from "../http/guards.js";
import { HttpError } from "../http/errors.js";
import { refreshPublicCatalog } from "../http/refresh-catalog.js";
import type { AuthService } from "../auth/service.js";
import { photoLinks } from "../storage/photos.js";
import type { UploadService } from "../storage/uploads.js";
import type { Env } from "../config/env.js";

const paperFileSchema = z.object({
  fileKey: z.string().min(1).max(200),
  contentType: z.string().trim().min(1).max(100),
});
const shopSchema = z.object({
  shopName: z.string().trim().min(1).max(80),
  tradeLicence: paperFileSchema,
  aadhaar: paperFileSchema,
  gst: paperFileSchema.optional(),
});
const hourSchema = z
  .object({
    day: z.number().int().min(0).max(6),
    closed: z.boolean(),
    opens: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    closes: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
  })
  .superRefine((hour, ctx) => {
    if (hour.closed) return;
    if (!hour.opens || !hour.closes || hour.opens >= hour.closes) {
      ctx.addIssue({
        code: "custom",
        message: "An open day needs an opening time before the closing time",
      });
    }
  });
const pointSchema = z.object({
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().min(1).max(200),
  longitude: z.number().gte(-180).lte(180),
  latitude: z.number().gte(-90).lte(90),
  openingHours: z.array(hourSchema).min(1).max(7),
  // The dealer's terms, one rule per line.
  rules: z.array(z.string().trim().min(1).max(300)).max(12).default([]),
});
const vehicleSchema = z
  .object({
    pickupPointId: z.string().min(1),
    type: vehicleTypeSchema,
    brand: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(40),
    registrationNumber: z.string().trim().min(4).max(16),
    photos: z.array(z.string().min(1)).min(1).max(8),
    // Rent is by the day and the half day. Hourly, weekly and kilometre rates are no longer used.
    pricePerHourPaise: paiseSchema.default(0),
    pricePerDayPaise: paiseSchema,
    pricePerHalfDayPaise: paiseSchema.optional(),
    pricePerWeekPaise: paiseSchema.default(0),
    depositPaise: paiseSchema,
    includedKmPerDay: z.number().int().nonnegative().default(0),
    extraKmRatePaise: paiseSchema.default(0),
    lateFeePerHourPaise: paiseSchema,
    fuelRule: z.enum(["full_to_full", "same_level"]),
  })
  .refine(
    (vehicle) =>
      vehicle.pricePerHalfDayPaise == null ||
      vehicle.pricePerHalfDayPaise <= vehicle.pricePerDayPaise,
    {
      message: "The half-day price cannot be more than the day price",
      path: ["pricePerHalfDayPaise"],
    },
  );
const blockSchema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
});
const licenceSchema = z.object({
  fileKey: z.string().min(1),
  contentType: z.string().min(1),
  expiresAt: z.iso.datetime(),
  vehicleTypes: z.array(vehicleTypeSchema).min(1),
  consentPurpose: z.literal(DRIVING_LICENCE_CONSENT),
  fullName: z.string().trim().min(2).max(80).optional(),
});
const partnerDocumentSchema = z
  .object({
    type: z.enum(["rental_licence", "rc", "permit", "insurance", "fitness", "puc"]),
    fileKey: z.string().min(1),
    contentType: z.string().min(1),
    expiresAt: z.iso.datetime(),
    consentPurpose: z.string().max(500).optional(),
    vehicleId: z.string().min(1).optional(),
  })
  .superRefine((body, ctx) => {
    if (
      body.type === "rental_licence" &&
      body.consentPurpose !== RENTAL_LICENCE_CONSENT
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Licence documents need recorded consent",
      });
    }
  });
const uploadSchema = z.object({
  contentType: z.string().trim().min(1).max(100),
  byteLength: z.number().int().positive(),
});
const finishSchema = z.object({
  fileKey: z.string().min(1),
  contentType: z.string().trim().min(1).max(100),
});
const shopPhotoSchema = z.object({
  photoKey: photoKeySchema,
});
const reviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(1).max(500),
});

export function catalogRouter(
  env: Env,
  auth: AuthService,
  catalog: CatalogService,
  uploads: UploadService,
  carsEnabled: () => Promise<boolean>,
): Router {
  const router = Router();
  const guards = createGuards(auth);
  const partner = [guards.requireAuth, guards.requireRole("partner")] as const;

  router.post(
    "/partners",
    guards.requireAuth,
    guards.requireRole("customer"),
    async (req, res) => {
      const body = parse(shopSchema, req.body);
      const person = actor(res);
      // Each paper must be this person's own upload, and really a photo or PDF.
      for (const paper of [body.tradeLicence, body.aadhaar, body.gst]) {
        if (paper) await uploads.assertDocument(person, paper.fileKey, paper.contentType);
      }
      const shop = await catalog.registerPartner(person, body.shopName, {
        tradeLicenceKey: body.tradeLicence.fileKey,
        aadhaarKey: body.aadhaar.fileKey,
        ...(body.gst ? { gstKey: body.gst.fileKey } : {}),
      });
      res.status(201).json(shop);
    },
  );

  router.post("/pickup-points", ...partner, async (req, res) => {
    const body = parse(pointSchema, req.body);
    res.status(201).json(await catalog.addPickupPoint(actor(res), pointInput(body)));
    refreshPublicCatalog();
  });

  router.patch("/pickup-points/:id", ...partner, async (req, res) => {
    const body = parse(pointSchema, req.body);
    res.json(
      await catalog.updatePickupPoint(actor(res), param(req.params.id), pointInput(body)),
    );
    refreshPublicCatalog();
  });

  router.post("/vehicles", ...partner, async (req, res) => {
    const body = parse(vehicleSchema, req.body);
    for (const photo of body.photos) await uploads.assertPhoto(actor(res), photo);
    const vehicle = await catalog.createVehicle(actor(res), body, await carsEnabled());
    res.status(201).json(presentVehicle(env, vehicle));
  });

  router.patch("/vehicles/:id", ...partner, async (req, res) => {
    const body = parse(vehicleSchema, req.body);
    for (const photo of body.photos) await uploads.assertPhoto(actor(res), photo);
    const vehicle = await catalog.updateVehicle(
      actor(res),
      param(req.params.id),
      body,
      await carsEnabled(),
    );
    res.json(presentVehicle(env, vehicle));
    refreshPublicCatalog();
  });

  router.post("/vehicles/:id/blocks", ...partner, async (req, res) => {
    const body = parse(blockSchema, req.body);
    res
      .status(201)
      .json(
        await catalog.addBlock(
          actor(res),
          param(req.params.id),
          new Date(body.from),
          new Date(body.to),
          new Date(),
        ),
      );
    refreshPublicCatalog();
  });

  router.delete("/vehicles/:id/blocks/:blockId", ...partner, async (req, res) => {
    await catalog.removeBlock(
      actor(res),
      param(req.params.id),
      param(req.params.blockId),
    );
    res.status(204).end();
    refreshPublicCatalog();
  });

  router.get("/documents/driving-licence", guards.requireAuth, async (_req, res) => {
    res.json({ licence: await catalog.drivingLicence(actor(res)) });
  });

  router.post("/documents/driving-licence", guards.requireAuth, async (req, res) => {
    const body = parse(licenceSchema, req.body);
    const person = actor(res);
    await uploads.assertDocument(person, body.fileKey, body.contentType);
    res.status(201).json(
      await catalog.addDrivingLicence(
        person,
        {
          type: "driving_licence",
          fileKey: body.fileKey,
          expiresAt: new Date(body.expiresAt),
          vehicleTypes: body.vehicleTypes,
          consentPurpose: body.consentPurpose,
          fullName: body.fullName,
        },
        new Date(),
      ),
    );
  });

  router.post("/documents/partner", ...partner, async (req, res) => {
    const body = parse(partnerDocumentSchema, req.body);
    const person = actor(res);
    await uploads.assertDocument(person, body.fileKey, body.contentType);
    res.status(201).json(
      await catalog.addPartnerDocument(
        person,
        {
          type: body.type,
          fileKey: body.fileKey,
          expiresAt: new Date(body.expiresAt),
          vehicleTypes: [],
          consentPurpose: body.consentPurpose,
          vehicleId: body.vehicleId,
        },
        new Date(),
      ),
    );
  });

  router.post("/uploads/documents", guards.requireAuth, async (req, res) => {
    const body = parse(uploadSchema, req.body);
    res
      .status(201)
      .json(await uploads.presignDocument(actor(res), body.contentType, body.byteLength));
  });

  router.post("/uploads/photos", guards.requireAuth, async (req, res) => {
    const body = parse(uploadSchema, req.body);
    res
      .status(201)
      .json(await uploads.presignPhoto(actor(res), body.contentType, body.byteLength));
  });

  router.post("/uploads/photos/finish", guards.requireAuth, async (req, res) => {
    const body = parse(finishSchema, req.body);
    const photo = await uploads.finishPhoto(actor(res), body.fileKey, body.contentType);
    res.json(photoLinks(env.PUBLIC_PHOTO_BASE_URL, photo.key));
  });

  router.patch("/partner/profile/photo", ...partner, async (req, res) => {
    const body = parse(shopPhotoSchema, req.body);
    const person = actor(res);
    await uploads.assertPhoto(person, body.photoKey);
    await catalog.updateShopPhoto(person, body.photoKey);
    refreshPublicCatalog();
    res.json(photoLinks(env.PUBLIC_PHOTO_BASE_URL, body.photoKey));
  });

  router.get(
    "/admin/partners/:id/papers/:paper/url",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      const paper = param(req.params.paper);
      if (!(SHOP_PAPERS as readonly string[]).includes(paper)) {
        throw new HttpError(404, "Paper not found");
      }
      const fileKey = await catalog.accessShopPaper(
        actor(res),
        param(req.params.id),
        paper as ShopPaper,
        new Date(),
      );
      const url = await uploads.presignPrivateGet(fileKey, env.PRESIGN_TTL_SECONDS);
      res.json({ url, expiresIn: env.PRESIGN_TTL_SECONDS });
    },
  );

  router.get("/documents/:id/url", guards.requireAuth, async (req, res) => {
    const fileKey = await catalog.accessDocument(
      actor(res),
      param(req.params.id),
      new Date(),
    );
    const url = await uploads.presignPrivateGet(fileKey, env.PRESIGN_TTL_SECONDS);
    res.json({ url, expiresIn: env.PRESIGN_TTL_SECONDS });
  });

  router.post(
    "/admin/users/:id/review",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      await review(catalog, res, "user", param(req.params.id), req.body);
    },
  );
  router.post(
    "/admin/partners/:id/review",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      await review(catalog, res, "partner", param(req.params.id), req.body);
    },
  );
  router.post(
    "/admin/vehicles/:id/review",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      await review(catalog, res, "vehicle", param(req.params.id), req.body);
    },
  );
  router.post(
    "/admin/documents/:id/review",
    guards.requireAuth,
    guards.requireRole("admin"),
    async (req, res) => {
      await review(catalog, res, "document", param(req.params.id), req.body);
    },
  );

  return router;
}

async function review(
  catalog: CatalogService,
  res: Response,
  kind: "user" | "partner" | "vehicle" | "document",
  id: string,
  body: unknown,
): Promise<void> {
  const decision = parse(reviewSchema, body);
  await catalog.review(
    actor(res),
    { kind, id },
    decision.decision,
    decision.reason,
    new Date(),
  );
  res.json({ ok: true });
  if (kind !== "user") refreshPublicCatalog();
}

function presentVehicle(
  env: Env,
  vehicle: { photos: string[] } & Record<string, unknown>,
) {
  return {
    ...vehicle,
    photos: vehicle.photos.map((key) => photoLinks(env.PUBLIC_PHOTO_BASE_URL, key)),
  };
}

function pointInput(
  body: z.infer<typeof pointSchema>,
): Omit<import("../domain/catalog-store.js").PickupRecord, "id" | "partnerId"> {
  return {
    name: body.name,
    address: body.address,
    longitude: body.longitude,
    latitude: body.latitude,
    openingHours: body.openingHours as OpeningHour[],
    rules: body.rules,
  };
}

function actor(res: Response): Actor {
  const value = res.locals.actor as Actor | undefined;
  if (!value) throw new HttpError(401, "Sign in required");
  return value;
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
