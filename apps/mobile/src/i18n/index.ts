import { en, type MessageKey } from "./en";

export type { MessageKey };

/**
 * English is the only complete file.
 * Assamese (as), Bodo (brx), and Hindi (hi) are added later as full dictionaries.
 */
export const LOCALES = ["en", "as", "brx", "hi"] as const;

export type Locale = (typeof LOCALES)[number];

const dictionaries: Partial<Record<Locale, typeof en>> = { en };

export function t(key: MessageKey): string {
  return dictionaries.en?.[key] ?? en[key];
}

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
}
