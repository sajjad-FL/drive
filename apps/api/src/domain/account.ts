import type { Actor, AuthService } from "../auth/service.js";
import { HttpError } from "../http/errors.js";
import type { PushTokens } from "../routes/notifications.js";
import type { UploadService } from "../storage/uploads.js";
import type { BookingService } from "./booking.js";
import type { CatalogService } from "./catalog.js";

export async function deleteAccount(input: {
  actor: Actor;
  auth: AuthService;
  bookings: BookingService;
  catalog: CatalogService;
  uploads: UploadService;
  tokens: PushTokens;
}): Promise<void> {
  if (input.actor.role === "admin") throw new HttpError(403, "Forbidden");
  const partnerId = await input.catalog.partnerIdFor(input.actor.userId);
  if (await input.bookings.hasOpenBooking(input.actor.userId, partnerId)) {
    throw new HttpError(409, "Finish the open booking before deleting the account");
  }
  const keys = await input.catalog.dropLicences(input.actor.userId);
  for (const key of keys) await input.uploads.removePrivate(key);
  await input.auth.erase(input.actor.userId);
  await input.tokens.unset(input.actor.userId);
}
