/**
 * A setting for the website. Next.js loads apps/web/.env and
 * apps/web/.env.local into process.env; the shell can override both.
 */
export function envValue(name: string): string {
  return process.env[name]?.trim() ?? "";
}
