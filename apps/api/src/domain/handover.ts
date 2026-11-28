import { randomInt, timingSafeEqual } from "node:crypto";
import type { Actor } from "../auth/service.js";
import { decryptSecret, encryptSecret } from "../auth/crypto.js";
import { HttpError } from "../http/errors.js";
import { transitionBooking } from "./booking-status.js";
import type {
  BookingStore,
  HandoverDamage,
  StoredBooking,
  StoredHandover,
} from "./booking-store.js";
import { settleReturn, type Settlement } from "./settlement.js";

export interface HandoverPhotos {
  assertPrivateImages(actor: Actor, keys: readonly string[]): Promise<void>;
}

export type PickupInput = {
  licenceSeen: boolean;
  photoKeys: string[];
  odometerKm: number;
  fuelNote: string;
  balancePaise: number;
  depositPaise: number;
  otp: string;
};

export type ReturnInput = {
  photoKeys: string[];
  odometerKm: number;
  fuelNote: string;
  damage: HandoverDamage[];
};

export function createHandoverService(input: {
  store: BookingStore;
  photos: HandoverPhotos;
  ttlMs: number;
  maxAttempts: number;
  encryptionKey: Buffer;
}) {
  return {
    issueCode(actor: Actor, bookingId: string, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await required(ops, bookingId);
        if (actor.role !== "customer" || booking.customerId !== actor.userId) {
          throw new HttpError(404, "Booking not found");
        }
        if (booking.status !== "CONFIRMED") {
          throw new HttpError(
            409,
            "The handover code is available once the booking is confirmed",
          );
        }
        const sealed = booking.handoverCode;
        if (
          sealed &&
          !sealed.usedAt &&
          sealed.expiresAt.getTime() > now.getTime() &&
          sealed.attempts >= input.maxAttempts
        ) {
          throw new HttpError(401, "Too many attempts");
        }
        const current = readableCode(booking, input.encryptionKey, now);
        if (current) return { code: current, expiresAt: booking.handoverCode?.expiresAt };
        const plain = String(randomInt(0, 1_000_000)).padStart(6, "0");
        const fresh = encryptSecret(Buffer.from(plain), input.encryptionKey);
        const expiresAt = new Date(now.getTime() + input.ttlMs);
        booking.handoverCode = { ...fresh, expiresAt, attempts: 0 };
        await ops.saveBooking(booking);
        return { code: plain, expiresAt };
      });
    },

    async pickup(actor: Actor, bookingId: string, body: PickupInput, now = new Date()) {
      if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
      if (body.licenceSeen !== true) {
        throw new HttpError(400, "Confirm that the original licence was seen");
      }
      await assertCount(input.store, body.photoKeys);
      await input.photos.assertPrivateImages(actor, body.photoKeys);
      const result = await input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        if (booking.status !== "CONFIRMED") {
          throw new HttpError(
            409,
            "The vehicle can be handed over once you have accepted",
          );
        }
        if (body.fuelNote.trim() === "")
          throw new HttpError(400, "Record the fuel level");
        if (!Number.isInteger(body.odometerKm) || body.odometerKm < 0) {
          throw new HttpError(400, "Record the odometer");
        }
        const price = booking.priceSnapshot;
        if (
          body.balancePaise !== price.partnerPayablePaise ||
          body.depositPaise !== price.depositPaise
        ) {
          throw new HttpError(409, "Record the balance and deposit from the booking");
        }
        const code = booking.handoverCode;
        if (
          code &&
          !code.usedAt &&
          code.expiresAt.getTime() > now.getTime() &&
          code.attempts >= input.maxAttempts
        ) {
          return { ok: false as const, status: 401, message: "Too many attempts" };
        }
        const plain = code ? readableCode(booking, input.encryptionKey, now) : null;
        if (!code || !plain || !codesMatch(plain, body.otp)) {
          if (code && !code.usedAt && code.expiresAt.getTime() > now.getTime()) {
            code.attempts += 1;
            await ops.saveBooking(booking);
            if (code.attempts >= input.maxAttempts) {
              return { ok: false as const, status: 401, message: "Too many attempts" };
            }
          }
          return { ok: false as const, status: 400, message: "Code does not match" };
        }
        code.usedAt = now;
        transitionBooking(booking, {
          to: "ON_TRIP",
          actorId: actor.userId,
          role: "partner",
          reason: "Handover recorded",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.insertHandover(blankHandover(booking, actor.userId, now, body));
        return { ok: true as const, status: booking.status };
      });
      if (!result.ok) throw new HttpError(result.status, result.message);
      return { status: result.status };
    },

    async returnVehicle(
      actor: Actor,
      bookingId: string,
      body: ReturnInput,
      now = new Date(),
    ) {
      if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
      if (body.photoKeys.length < 1) throw new HttpError(400, "Upload the return photos");
      if (body.fuelNote.trim() === "") throw new HttpError(400, "Record the fuel level");
      const damageKeys = body.damage.flatMap((item) => item.photoKeys);
      await input.photos.assertPrivateImages(actor, [...body.photoKeys, ...damageKeys]);
      return input.store.transaction(async (ops) => {
        const booking = await ownedPartner(ops, actor, bookingId);
        if (booking.status !== "ON_TRIP") {
          throw new HttpError(409, "The vehicle is not out on a trip");
        }
        const pickup = (await ops.handovers(booking.id)).find(
          (row) => row.kind === "pickup",
        );
        if (!pickup) throw new HttpError(409, "Record the pickup handover first");
        if (body.odometerKm < pickup.odometerKm) {
          throw new HttpError(400, "Odometer cannot go backwards");
        }
        for (const item of body.damage) {
          if (item.description.trim() === "" || item.photoKeys.length < 1) {
            throw new HttpError(400, "Each damage item needs a description and a photo");
          }
          if (!Number.isInteger(item.amountPaise) || item.amountPaise < 0) {
            throw new HttpError(400, "Damage amounts must be whole paise");
          }
        }
        const damagePaise = body.damage.reduce((sum, item) => sum + item.amountPaise, 0);
        const price = booking.priceSnapshot;
        const bill = settleReturn({
          pickupOdometerKm: pickup.odometerKm,
          returnOdometerKm: body.odometerKm,
          bookedReturnAt: booking.returnAt,
          returnedAt: now,
          includedKmPerDay: price.includedKmPerDay,
          rent: price,
          extraKmRatePaise: price.extraKmRatePaise,
          lateFeePerHourPaise: price.lateFeePerHourPaise,
          depositPaise: price.depositPaise,
          damagePaise,
        });
        transitionBooking(booking, {
          to: "RETURNED",
          actorId: actor.userId,
          role: "partner",
          reason: "Return recorded",
          at: now,
        });
        await ops.saveBooking(booking);
        await ops.deleteLocks(booking.id);
        await ops.insertHandover({
          ...blankHandover(booking, actor.userId, now, {
            ...body,
            licenceSeen: false,
            balancePaise: 0,
            depositPaise: price.depositPaise,
            otp: "",
          }),
          kind: "return",
          drivenKm: bill.drivenKm,
          includedKm: bill.includedKm,
          extraKm: bill.extraKm,
          extraKmPaise: bill.extraKmPaise,
          lateHours: bill.lateHours,
          lateFeePaise: bill.lateFeePaise,
          damagePaise: bill.damagePaise,
          damage: body.damage,
        });
        return billView(booking.status, bill, body.odometerKm, body.damage);
      });
    },

    bill(actor: Actor, bookingId: string) {
      return input.store.transaction(async (ops) => {
        const booking = await visible(ops, actor, bookingId);
        const row = (await ops.handovers(booking.id)).find(
          (item) => item.kind === "return",
        );
        if (!row) throw new HttpError(404, "The return bill is not ready");
        return billFrom(booking.status, row);
      });
    },

    decide(actor: Actor, bookingId: string, decision: BillDecision, now = new Date()) {
      return input.store.transaction(async (ops) => {
        const booking = await required(ops, bookingId);
        if (actor.role !== "customer" || booking.customerId !== actor.userId) {
          throw new HttpError(404, "Booking not found");
        }
        if (booking.status !== "RETURNED") {
          throw new HttpError(
            409,
            "The bill can be answered once the vehicle is returned",
          );
        }
        if (decision.decision === "accept") {
          if (decision.depositRefundConfirmed !== true) {
            throw new HttpError(400, "Confirm the deposit refund");
          }
          transitionBooking(booking, {
            to: "COMPLETED",
            actorId: actor.userId,
            role: "customer",
            reason: "Customer accepted the bill",
            at: now,
          });
        } else {
          transitionBooking(booking, {
            to: "DISPUTED",
            actorId: actor.userId,
            role: "customer",
            reason: decision.reason,
            at: now,
          });
        }
        await ops.saveBooking(booking);
        return { status: booking.status };
      });
    },
  };
}

export type HandoverService = ReturnType<typeof createHandoverService>;

export type BillDecision =
  | { decision: "accept"; depositRefundConfirmed: true }
  | { decision: "dispute"; reason: string };

async function assertCount(store: BookingStore, keys: readonly string[]) {
  const min = await store.transaction(
    async (ops) => (await ops.settings()).handoverPhotoMin,
  );
  if (keys.length < min) throw new HttpError(400, `Upload at least ${min} photos`);
}

async function required(
  ops: Parameters<Parameters<BookingStore["transaction"]>[0]>[0],
  bookingId: string,
): Promise<StoredBooking> {
  const booking = await ops.booking(bookingId);
  if (!booking) throw new HttpError(404, "Booking not found");
  return booking;
}

async function ownedPartner(
  ops: Parameters<Parameters<BookingStore["transaction"]>[0]>[0],
  actor: Actor,
  bookingId: string,
): Promise<StoredBooking> {
  if (actor.role !== "partner") throw new HttpError(403, "Forbidden");
  const booking = await required(ops, bookingId);
  const partner = await ops.partner(booking.partnerId);
  if (!partner || partner.userId !== actor.userId) throw new HttpError(403, "Forbidden");
  return booking;
}

async function visible(
  ops: Parameters<Parameters<BookingStore["transaction"]>[0]>[0],
  actor: Actor,
  bookingId: string,
): Promise<StoredBooking> {
  const booking = await required(ops, bookingId);
  if (actor.role === "customer" && booking.customerId === actor.userId) return booking;
  if (actor.role === "partner") {
    const partner = await ops.partner(booking.partnerId);
    if (partner?.userId === actor.userId) return booking;
  }
  throw new HttpError(404, "Booking not found");
}

function readableCode(booking: StoredBooking, key: Buffer, now: Date): string | null {
  const sealed = booking.handoverCode;
  if (!sealed || sealed.usedAt || sealed.expiresAt.getTime() <= now.getTime())
    return null;
  if (sealed.attempts >= Number.MAX_SAFE_INTEGER) return null;
  try {
    return decryptSecret(sealed, key).toString("utf8");
  } catch {
    return null;
  }
}

function codesMatch(expected: string, received: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function blankHandover(
  booking: StoredBooking,
  actorId: string,
  at: Date,
  body:
    | PickupInput
    | (ReturnInput & {
        licenceSeen: boolean;
        balancePaise: number;
        depositPaise: number;
      }),
): Omit<StoredHandover, "id"> {
  return {
    bookingId: booking.id,
    kind: "pickup",
    actorId,
    at,
    odometerKm: body.odometerKm,
    fuelNote: body.fuelNote.trim(),
    photoKeys: body.photoKeys,
    licenceSeen: body.licenceSeen,
    balancePaise: body.balancePaise,
    depositPaise: body.depositPaise,
    drivenKm: 0,
    includedKm: 0,
    extraKm: 0,
    extraKmPaise: 0,
    lateHours: 0,
    lateFeePaise: 0,
    damagePaise: 0,
    damage: [],
  };
}

function billView(
  status: StoredBooking["status"],
  bill: Settlement,
  odometerKm: number,
  damage: HandoverDamage[],
) {
  return {
    status,
    odometerKm,
    drivenKm: bill.drivenKm,
    includedKm: bill.includedKm,
    extraKm: bill.extraKm,
    chargesPaise: bill.chargesPaise,
    depositRefundPaise: bill.depositRefundPaise,
    lines: bill.lines,
    damage: damage.map((item) => ({
      description: item.description,
      amountPaise: item.amountPaise,
    })),
  };
}

function billFrom(status: StoredBooking["status"], row: StoredHandover) {
  return {
    status,
    odometerKm: row.odometerKm,
    drivenKm: row.drivenKm,
    includedKm: row.includedKm,
    extraKm: row.extraKm,
    chargesPaise: row.extraKmPaise + row.lateFeePaise + row.damagePaise,
    depositRefundPaise: row.depositPaise,
    lines: [
      { code: "extra_km" as const, label: "Extra kilometres", paise: row.extraKmPaise },
      { code: "late_fee" as const, label: "Late return", paise: row.lateFeePaise },
      { code: "damage" as const, label: "Damage", paise: row.damagePaise },
      {
        code: "deposit_refund" as const,
        label: "Deposit refund",
        paise: row.depositPaise,
      },
    ],
    damage: row.damage.map((item) => ({
      description: item.description,
      amountPaise: item.amountPaise,
    })),
  };
}
