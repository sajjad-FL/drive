import { Router } from "express";
import type { AuthService } from "../auth/service.js";
import type { BookingService } from "../domain/booking.js";
import type { CatalogService } from "../domain/catalog.js";
import { documentWarning, earningsReport } from "../domain/earnings.js";
import { HttpError } from "../http/errors.js";
import { createGuards } from "../http/guards.js";
import type { Actor } from "../auth/service.js";
import type { Env } from "../config/env.js";
import { photoLinks } from "../storage/photos.js";

export function partnerRouter(
  env: Env,
  auth: AuthService,
  catalog: CatalogService,
  bookings: BookingService,
): Router {
  const guards = createGuards(auth);
  const router = Router();

  router.get(
    "/partner/desk",
    guards.requireAuth,
    guards.requireRole("partner"),
    async (_req, res, next) => {
      try {
        const actor = readActor(res);
        const shop = await catalog.shop(actor);
        const queue = await bookings.queueFor(actor, shop.partnerId);
        const now = new Date();
        const contacts = await customerContacts(
          auth,
          queue.bookings.filter((booking) => LIVE.has(booking.status)),
        );
        const rows = queue.bookings.map((booking) => ({
          id: booking.id,
          status: booking.status,
          acceptBy: booking.acceptBy?.toISOString(),
          pickupAt: booking.pickupAt.toISOString(),
          returnAt: booking.returnAt.toISOString(),
          vehicleId: booking.vehicleId,
          partnerPayablePaise: booking.price.partnerPayablePaise,
          depositPaise: booking.price.depositPaise,
          bookingFeePaise: booking.price.bookingFeePaise,
          ...(LIVE.has(booking.status) ? contacts.get(booking.customerId) : {}),
        }));
        res.json({
          shopName: shop.shopName,
          shopStatus: shop.shopStatus,
          shopPhoto: shop.shopPhotoKey
            ? photoLinks(env.PUBLIC_PHOTO_BASE_URL, shop.shopPhotoKey).url
            : "",
          vehicles: shop.vehicles,
          pickups: shop.pickups,
          blocks: shop.blocks.map((block) => ({
            id: block.id,
            vehicleId: block.vehicleId,
            from: block.from.toISOString(),
            to: block.to.toISOString(),
          })),
          documents: shop.documents.map((document) => ({
            id: document.id,
            ownerType: document.ownerType,
            ownerId: document.ownerId,
            type: document.type,
            expiresAt: document.expiresAt.toISOString(),
            reviewStatus: document.reviewStatus,
            warning: documentWarning(document.expiresAt, now, queue.documentWarnDays),
          })),
          bookings: rows,
          reviews: queue.reviews,
          handoverPhotoMin: queue.handoverPhotoMin,
          earnings: earningsReport(
            rows.map((row) => ({
              status: row.status,
              bookingFeePaise: row.bookingFeePaise,
              partnerPayablePaise: row.partnerPayablePaise,
            })),
          ),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}

/** Bookings still in play. Only these show the customer's name and phone to the shop. */
const LIVE = new Set(["REQUESTED", "PAYMENT_PENDING", "CONFIRMED", "ON_TRIP", "RETURNED"]);

async function customerContacts(
  auth: AuthService,
  bookings: { customerId: string }[],
): Promise<Map<string, { customerName: string; customerPhone: string }>> {
  const ids = [...new Set(bookings.map((booking) => booking.customerId))];
  const found = await Promise.all(
    ids.map(async (id) => {
      try {
        const person = await auth.profile(id);
        return [id, { customerName: person.name, customerPhone: person.phone }] as const;
      } catch {
        return null;
      }
    }),
  );
  return new Map(found.filter((entry) => entry !== null));
}

function readActor(res: { locals: { actor?: Actor } }): Actor {
  const actor = res.locals.actor;
  if (!actor) throw new HttpError(401, "Sign in required");
  return actor;
}
