/** Ask the public site to drop its catalogue cache. Skipped until both env values are set. */
export function refreshPublicCatalog(): void {
  const origin = process.env.WEB_ORIGIN?.replace(/\/$/, "");
  const secret = process.env.REVALIDATE_SECRET;
  if (!origin || !secret) return;
  void fetch(new URL("/revalidate", origin), {
    method: "POST",
    headers: { "x-revalidate-secret": secret },
  }).catch(() => undefined);
}
