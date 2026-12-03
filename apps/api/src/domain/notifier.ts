import type { SmsSender } from "../auth/sms.js";
import { HttpError } from "../http/errors.js";
import { Notification } from "../models/system.js";

const PUSH_URL = "https://exp.host/--/api/v2/push/send";
const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/;

export type TemplateName =
  | "pickup_customer"
  | "pickup_partner"
  | "ready_unanswered"
  | "request_expired"
  | "no_show"
  | "late_return"
  | "late_return_next"
  | "sos"
  | "booking_event";

export type Notice = { title: string; body: string; path?: string };

export function renderTemplate(name: TemplateName, when: string): Notice {
  switch (name) {
    case "pickup_customer":
      return {
        title: "Pickup reminder",
        body: `Your vehicle pickup is at ${when}.`,
      };
    case "pickup_partner":
      return {
        title: "Pickup reminder",
        body: `A pickup is at ${when}. Confirm the vehicle is ready.`,
      };
    case "ready_unanswered":
      return {
        title: "Vehicle not confirmed",
        body: `No ready confirmation for the ${when} pickup.`,
      };
    case "request_expired":
      return {
        title: "Request expired",
        body: "The booking request expired. The booking fee will be refunded.",
      };
    case "no_show":
      return {
        title: "No-show",
        body: `The pickup at ${when} was marked a no-show.`,
      };
    case "late_return":
      return {
        title: "Late return",
        body: `The return due at ${when} is still out.`,
      };
    case "late_return_next":
      return {
        title: "Vehicle still out",
        body: `The vehicle for your ${when} pickup is not back yet.`,
      };
    case "sos":
      return {
        title: "SOS",
        body: `A rider needs help. Location: ${when}.`,
      };
    case "booking_event":
      return { title: "Booking update", body: when };
  }
}

export function kolkataLabel(instant: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

export interface PushSender {
  send(token: string, notice: Notice): Promise<void>;
}

export interface NoticeLog {
  claim(input: {
    key: string;
    userId: string;
    channel: "push" | "sms" | "in_app";
    title: string;
    body: string;
    href?: string;
  }): Promise<boolean>;
  release(key: string): Promise<void>;
}

export function createExpoPush(fetchImpl: typeof fetch = fetch): PushSender {
  // ponytail: no push-receipt poll. Add it when DeviceNotRegistered starts sticking.
  return {
    async send(token, notice) {
      if (!TOKEN.test(token)) return;
      const response = await fetchImpl(PUSH_URL, {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          to: token,
          title: notice.title,
          body: notice.body,
          sound: "default",
          ...(notice.path ? { data: { url: notice.path } } : {}),
        }),
      });
      if (!response.ok) throw new HttpError(502, "Push request failed");
    },
  };
}

export function createNotifier(input: {
  sms: SmsSender;
  push: PushSender;
  log: NoticeLog;
}) {
  return {
    async send(message: {
      userId: string;
      phone?: string;
      pushToken?: string;
      template: TemplateName;
      bookingId: string;
      when: string;
      notice?: Notice;
      path?: string;
      eventKey?: string;
    }): Promise<void> {
      const notice = message.notice ?? renderTemplate(message.template, message.when);
      const pushNotice = message.path ? { ...notice, path: message.path } : notice;
      const keyed = { ...message, template: message.eventKey ?? message.template };
      // The website bell reads this row. Push and SMS stay optional.
      await input.log.claim({
        key: `${keyed.template}:${keyed.bookingId}:${keyed.userId}:in_app`,
        userId: message.userId,
        channel: "in_app",
        title: notice.title,
        body: notice.body,
        href: message.path ?? "",
      });
      if (message.pushToken && TOKEN.test(message.pushToken)) {
        await deliver(input, keyed, "push", notice, () =>
          input.push.send(message.pushToken ?? "", pushNotice),
        );
      }
      if (message.phone) {
        await deliver(input, keyed, "sms", notice, () =>
          input.sms.send(message.phone ?? "", `${notice.title}. ${notice.body}`),
        );
      }
    },
  };
}

export type Notifier = ReturnType<typeof createNotifier>;

async function deliver(
  input: { log: NoticeLog },
  message: { userId: string; template: string; bookingId: string },
  channel: "push" | "sms",
  notice: Notice,
  send: () => Promise<void>,
): Promise<void> {
  const key = `${message.template}:${message.bookingId}:${message.userId}:${channel}`;
  const claimed = await input.log.claim({
    key,
    userId: message.userId,
    channel,
    ...notice,
  });
  if (!claimed) return;
  try {
    await send();
  } catch (error) {
    await input.log.release(key);
    throw error;
  }
}

export function memoryNoticeLog(): NoticeLog & {
  rows: {
    key: string;
    channel: "push" | "sms" | "in_app";
    title: string;
    body: string;
    href: string;
  }[];
} {
  const rows: {
    key: string;
    channel: "push" | "sms" | "in_app";
    title: string;
    body: string;
    href: string;
  }[] = [];
  return {
    rows,
    async claim(input) {
      if (rows.some((row) => row.key === input.key)) return false;
      rows.push({
        key: input.key,
        channel: input.channel,
        title: input.title,
        body: input.body,
        href: input.href ?? "",
      });
      return true;
    },
    async release(key) {
      const index = rows.findIndex((row) => row.key === key);
      if (index >= 0) rows.splice(index, 1);
    },
  };
}

export function mongoNoticeLog(): NoticeLog {
  return {
    async claim(input) {
      try {
        await Notification.create({
          userId: input.userId,
          channel: input.channel,
          title: input.title,
          body: input.body,
          href: input.href ?? "",
          dedupeKey: input.key,
        });
        return true;
      } catch (error: unknown) {
        if (duplicate(error)) return false;
        throw error;
      }
    },
    async release(key) {
      await Notification.deleteOne({ dedupeKey: key });
    },
  };
}

function duplicate(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === 11000
  );
}
