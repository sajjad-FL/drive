import { randomUUID } from "node:crypto";
import type { BookingStatus } from "@drivekhom/shared";
import type { BookingService } from "./booking.js";
import type { MemoryBookingStore } from "./booking-memory.js";
import { templateScreen } from "./booking-alerts.js";
import { kolkataLabel, type Notifier, type TemplateName } from "./notifier.js";
import type { PaymentService } from "./payments.js";

export const JOB_NAMES = [
  "release_unpaid",
  "expire_request",
  "pickup_reminder",
  "ready_check",
  "no_show",
  "late_return",
] as const;

export type JobName = (typeof JOB_NAMES)[number];

export const STALE_LOCK_MS = 2 * 60_000;
const RETRY_MS = 30_000;
const MAX_ATTEMPTS = 8;
const HOUR_MS = 60 * 60_000;
const MINUTE_MS = 60_000;

export type JobRules = {
  pickupReminderHours: number;
  readyReplyMinutes: number;
  noShowAfterHours: number;
};

export type JobBooking = {
  id: string;
  status: BookingStatus;
  customerId: string;
  partnerId: string;
  vehicleId: string;
  pickupAt: Date;
  returnAt: Date;
  holdExpiresAt?: Date;
  acceptBy?: Date;
  readyConfirmedAt?: Date;
};

export type JobContact = {
  userId: string;
  phone?: string;
  pushToken?: string;
};

export type QueuedJob = {
  id: string;
  key: string;
  name: JobName;
  bookingId: string;
  runAt: Date;
  status: "pending" | "running" | "done" | "failed";
  lockedAt?: Date;
  attempts: number;
};

export interface JobQueue {
  upsert(job: { name: JobName; bookingId: string; runAt: Date }): Promise<void>;
  claim(now: Date, staleBefore: Date): Promise<QueuedJob | null>;
  finish(id: string): Promise<void>;
  release(id: string, runAt: Date, failed: boolean): Promise<void>;
}

export interface JobSource {
  rules(): Promise<JobRules>;
  bookings(): Promise<JobBooking[]>;
  booking(id: string): Promise<JobBooking | null>;
  contact(userId: string): Promise<JobContact | null>;
  admins(): Promise<JobContact[]>;
  partnerUserId(partnerId: string): Promise<string | null>;
  nextBooking(
    vehicleId: string,
    after: Date,
    exceptId: string,
  ): Promise<JobBooking | null>;
}

const ACTIVE = new Set(["PAYMENT_PENDING", "REQUESTED", "CONFIRMED", "ON_TRIP"]);

export function planBookingJobs(
  booking: {
    id: string;
    status: string;
    pickupAt: Date;
    returnAt: Date;
    holdExpiresAt?: Date;
    acceptBy?: Date;
  },
  rules: JobRules,
): { name: JobName; bookingId: string; runAt: Date }[] {
  const jobs: { name: JobName; bookingId: string; runAt: Date }[] = [];
  const add = (name: JobName, runAt: Date | undefined) => {
    if (runAt) jobs.push({ name, bookingId: booking.id, runAt });
  };
  if (booking.status === "PAYMENT_PENDING") add("release_unpaid", booking.holdExpiresAt);
  if (booking.status === "REQUESTED") add("expire_request", booking.acceptBy);
  if (booking.status === "CONFIRMED") {
    const reminder = new Date(
      booking.pickupAt.getTime() - rules.pickupReminderHours * HOUR_MS,
    );
    add("pickup_reminder", reminder);
    add(
      "ready_check",
      new Date(reminder.getTime() + rules.readyReplyMinutes * MINUTE_MS),
    );
    add(
      "no_show",
      new Date(booking.pickupAt.getTime() + rules.noShowAfterHours * HOUR_MS),
    );
  }
  if (booking.status === "ON_TRIP") add("late_return", booking.returnAt);
  return jobs;
}

export function memoryJobQueue(): JobQueue {
  const jobs: QueuedJob[] = [];
  return {
    async upsert(job) {
      const key = jobKey(job.name, job.bookingId);
      const existing = jobs.find((row) => row.key === key);
      if (!existing) {
        jobs.push({ ...job, id: randomUUID(), key, status: "pending", attempts: 0 });
        return;
      }
      if (existing.status === "pending") existing.runAt = job.runAt;
    },
    async claim(now, staleBefore) {
      const job = jobs
        .filter(
          (row) =>
            (row.status === "pending" && row.runAt.getTime() <= now.getTime()) ||
            (row.status === "running" &&
              row.lockedAt !== undefined &&
              row.lockedAt.getTime() <= staleBefore.getTime()),
        )
        .sort((left, right) => left.runAt.getTime() - right.runAt.getTime())[0];
      if (!job) return null;
      job.status = "running";
      job.lockedAt = now;
      job.attempts += 1;
      return { ...job };
    },
    async finish(id) {
      const job = jobs.find((row) => row.id === id);
      if (!job) return;
      job.status = "done";
      job.lockedAt = undefined;
    },
    async release(id, runAt, failed) {
      const job = jobs.find((row) => row.id === id);
      if (!job) return;
      job.status = failed ? "failed" : "pending";
      job.runAt = runAt;
      job.lockedAt = undefined;
    },
  };
}

export function memoryJobSource(
  store: MemoryBookingStore,
  contacts: ReadonlyMap<string, JobContact>,
  admins: readonly JobContact[],
  rules: JobRules,
): JobSource {
  const toJob = (booking: MemoryBookingStore["bookings"][number]): JobBooking => ({
    id: booking.id,
    status: booking.status,
    customerId: booking.customerId,
    partnerId: booking.partnerId,
    vehicleId: booking.vehicleId,
    pickupAt: booking.pickupAt,
    returnAt: booking.returnAt,
    holdExpiresAt: booking.holdExpiresAt,
    acceptBy: booking.acceptBy,
    readyConfirmedAt: booking.readyConfirmedAt,
  });
  return {
    async rules() {
      return rules;
    },
    async bookings() {
      return store.bookings.filter((row) => ACTIVE.has(row.status)).map(toJob);
    },
    async booking(id) {
      const row = store.bookings.find((booking) => booking.id === id);
      return row ? toJob(row) : null;
    },
    async contact(userId) {
      return contacts.get(userId) ?? null;
    },
    async admins() {
      return [...admins];
    },
    async partnerUserId(partnerId) {
      return store.partners.find((row) => row.id === partnerId)?.userId ?? null;
    },
    async nextBooking(vehicleId, after, exceptId) {
      const next = store.bookings
        .filter(
          (row) =>
            row.id !== exceptId &&
            row.vehicleId === vehicleId &&
            row.pickupAt.getTime() >= after.getTime() &&
            (row.status === "REQUESTED" || row.status === "CONFIRMED"),
        )
        .sort((left, right) => left.pickupAt.getTime() - right.pickupAt.getTime())[0];
      return next ? toJob(next) : null;
    },
  };
}

export function createJobRunner(input: {
  queue: JobQueue;
  source: JobSource;
  bookings: BookingService;
  payments: PaymentService;
  notifier: Notifier;
  onError?: (error: unknown) => void;
}) {
  return {
    async tick(now = new Date()): Promise<number> {
      const rules = await input.source.rules();
      for (const booking of await input.source.bookings()) {
        for (const job of planBookingJobs(booking, rules)) {
          await input.queue.upsert(job);
        }
      }
      let ran = 0;
      for (;;) {
        const job = await input.queue.claim(now, new Date(now.getTime() - STALE_LOCK_MS));
        if (!job) return ran;
        ran += 1;
        try {
          await runJob(input, job, now);
          await input.queue.finish(job.id);
        } catch (error) {
          input.onError?.(error);
          const failed = job.attempts >= MAX_ATTEMPTS;
          const runAt = new Date(now.getTime() + job.attempts * RETRY_MS);
          await input.queue.release(job.id, runAt, failed);
        }
      }
    },
  };
}

async function runJob(
  input: {
    source: JobSource;
    bookings: BookingService;
    payments: PaymentService;
    notifier: Notifier;
  },
  job: QueuedJob,
  now: Date,
): Promise<void> {
  const booking = await input.source.booking(job.bookingId);
  if (!booking) return;
  if (job.name === "release_unpaid") {
    if (
      booking.status === "PAYMENT_PENDING" &&
      booking.holdExpiresAt &&
      booking.holdExpiresAt.getTime() <= now.getTime()
    ) {
      await input.bookings.expireUnpaid(booking.id, now);
    }
    return;
  }
  if (job.name === "expire_request") {
    if (
      booking.status !== "REQUESTED" ||
      !booking.acceptBy ||
      booking.acceptBy.getTime() > now.getTime()
    ) {
      return;
    }
    await input.bookings.expireUnanswered(booking.id, now);
    await input.payments.submitPendingRefunds(booking.id);
    await notifyPair(input, booking, "request_expired", booking.pickupAt);
    return;
  }
  if (job.name === "pickup_reminder") {
    if (booking.status !== "CONFIRMED") return;
    await notifyPair(
      input,
      booking,
      "pickup_customer",
      booking.pickupAt,
      "pickup_partner",
    );
    return;
  }
  if (job.name === "ready_check") {
    if (booking.status !== "CONFIRMED" || booking.readyConfirmedAt) return;
    const when = kolkataLabel(booking.pickupAt);
    for (const admin of await input.source.admins()) {
      await input.notifier.send({
        userId: admin.userId,
        phone: admin.phone,
        pushToken: admin.pushToken,
        template: "ready_unanswered",
        bookingId: booking.id,
        when,
        path: templateScreen("admin", "ready_unanswered", booking.id),
      });
    }
    return;
  }
  if (job.name === "no_show") {
    await input.bookings.markNoShow(booking.id, now);
    const after = await input.source.booking(booking.id);
    if (after?.status === "NO_SHOW") {
      await notifyPair(input, booking, "no_show", booking.pickupAt);
    }
    return;
  }
  if (job.name === "late_return") {
    if (booking.status !== "ON_TRIP" || booking.returnAt.getTime() > now.getTime())
      return;
    await notifyPair(input, booking, "late_return", booking.returnAt);
    const next = await input.source.nextBooking(
      booking.vehicleId,
      booking.returnAt,
      booking.id,
    );
    if (!next) return;
    const customer = await input.source.contact(next.customerId);
    if (!customer) return;
    await input.notifier.send({
      userId: customer.userId,
      phone: customer.phone,
      pushToken: customer.pushToken,
      template: "late_return_next",
      bookingId: next.id,
      when: kolkataLabel(next.pickupAt),
      path: templateScreen("customer", "late_return_next", next.id),
    });
  }
}

type JobTemplate = Exclude<TemplateName, "booking_event">;

async function notifyPair(
  input: { source: JobSource; notifier: Notifier },
  booking: JobBooking,
  customerTemplate: JobTemplate,
  whenAt: Date,
  partnerTemplate: JobTemplate = customerTemplate,
): Promise<void> {
  const when = kolkataLabel(whenAt);
  const customer = await input.source.contact(booking.customerId);
  if (customer) {
    await input.notifier.send({
      userId: customer.userId,
      phone: customer.phone,
      pushToken: customer.pushToken,
      template: customerTemplate,
      bookingId: booking.id,
      when,
      path: templateScreen("customer", customerTemplate, booking.id),
    });
  }
  const partnerUserId = await input.source.partnerUserId(booking.partnerId);
  const partner = partnerUserId ? await input.source.contact(partnerUserId) : null;
  if (!partner) return;
  await input.notifier.send({
    userId: partner.userId,
    phone: partner.phone,
    pushToken: partner.pushToken,
    template: partnerTemplate,
    bookingId: booking.id,
    when,
    path: templateScreen("partner", partnerTemplate, booking.id),
  });
}

function jobKey(name: JobName, bookingId: string): string {
  return `${name}:${bookingId}`;
}
