const INTERNATIONAL = /^\+[1-9]\d{7,14}$/;

/** Indian mobiles are entered as 10 digits. Anything else must already include the country code. */
export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[\s()-]/g, "");
  if (INTERNATIONAL.test(compact)) return compact;
  if (/^[6-9]\d{9}$/.test(compact)) return `+91${compact}`;
  return null;
}
