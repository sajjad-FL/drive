import { HttpError } from "../http/errors.js";
import type { Env } from "../config/env.js";

export interface SmsSender {
  send(phone: string, body: string): Promise<void>;
}

/** Development and test only. Production must plug in a real provider. */
export class ConsoleSmsSender implements SmsSender {
  async send(phone: string, body: string): Promise<void> {
    console.info(`DriveKhom SMS to ${phone}: ${body}`);
  }
}

export class UnavailableSmsSender implements SmsSender {
  async send(): Promise<void> {
    throw new HttpError(503, "SMS is not configured");
  }
}

export function smsSenderFor(nodeEnv: Env["NODE_ENV"]): SmsSender {
  if (nodeEnv === "production") return new UnavailableSmsSender();
  return new ConsoleSmsSender();
}
