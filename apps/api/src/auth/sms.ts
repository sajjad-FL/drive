import { HttpError } from "../http/errors.js";
import type { Env } from "../config/env.js";

export interface SmsSender {
  send(phone: string, body: string): Promise<void>;
}

export type Fast2SmsConfig = {
  apiKey: string;
  phoneNumberId: string;
  otpMessageId: string;
  appointmentMessageId?: string;
};

/** Development and test only. Production uses Fast2SMS WhatsApp Cloud API. */
export class ConsoleSmsSender implements SmsSender {
  async send(phone: string, body: string): Promise<void> {
    console.info(`Dwijo SMS to ${phone}: ${body}`);
  }
}

export class UnavailableSmsSender implements SmsSender {
  async send(): Promise<void> {
    throw new HttpError(503, "SMS is not configured");
  }
}

/** Sends WhatsApp template messages via Fast2SMS WhatsApp Cloud API. */
export class Fast2SmsWhatsAppSender implements SmsSender {
  constructor(
    private readonly config: Fast2SmsConfig,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(phone: string, body: string): Promise<void> {
    const number = normalizeWhatsAppNumber(phone);
    if (!number) {
      throw new HttpError(400, "Invalid phone number for WhatsApp delivery");
    }

    const otpMatch = body.match(/\b(\d{6})\b/);
    const messageId = otpMatch
      ? this.config.otpMessageId
      : (this.config.appointmentMessageId ?? "");
    if (!messageId) {
      // Non-OTP notification without a configured template; skip without failing the caller.
      return;
    }

    const variablesValues = otpMatch ? otpMatch[1]! : body;
    const url = new URL("https://www.fast2sms.com/dev/whatsapp");
    url.searchParams.set("message_id", messageId);
    url.searchParams.set("phone_number_id", this.config.phoneNumberId);
    url.searchParams.set("numbers", number);
    url.searchParams.set("variables_values", variablesValues);

    const response = await this.fetchImpl(url, {
      method: "GET",
      headers: {
        Authorization: this.config.apiKey,
      },
    });

    if (!response.ok) {
      throw new HttpError(502, `Fast2SMS WhatsApp request failed (${response.status})`);
    }

    const payload = (await response.json().catch(() => null)) as {
      status?: boolean;
      return?: boolean;
      message?: string | string[];
    } | null;

    if (payload && payload.status === false) {
      const detail = Array.isArray(payload.message)
        ? payload.message.join(", ")
        : payload.message;
      throw new HttpError(502, detail || "Fast2SMS WhatsApp delivery failed");
    }
  }
}

function normalizeWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 10) {
    return digits;
  }
  return digits;
}

export function smsSenderFor(
  envOrMode:
    | Env["NODE_ENV"]
    | Pick<
        Env,
        | "NODE_ENV"
        | "FAST2SMS_API_KEY"
        | "FAST2SMS_PHONE_NUMBER_ID"
        | "FAST2SMS_MESSAGE_ID_OTP"
        | "FAST2SMS_MESSAGE_ID_APPOINTMENT"
      >,
): SmsSender {
  if (typeof envOrMode === "string") {
    if (envOrMode === "production") return new UnavailableSmsSender();
    return new ConsoleSmsSender();
  }

  if (envOrMode.NODE_ENV !== "production") {
    return new ConsoleSmsSender();
  }

  if (
    envOrMode.FAST2SMS_API_KEY &&
    envOrMode.FAST2SMS_PHONE_NUMBER_ID &&
    envOrMode.FAST2SMS_MESSAGE_ID_OTP
  ) {
    return new Fast2SmsWhatsAppSender({
      apiKey: envOrMode.FAST2SMS_API_KEY,
      phoneNumberId: envOrMode.FAST2SMS_PHONE_NUMBER_ID,
      otpMessageId: envOrMode.FAST2SMS_MESSAGE_ID_OTP,
      appointmentMessageId: envOrMode.FAST2SMS_MESSAGE_ID_APPOINTMENT || undefined,
    });
  }

  return new UnavailableSmsSender();
}
