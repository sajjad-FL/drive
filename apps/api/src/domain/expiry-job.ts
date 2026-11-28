import type { CatalogStores } from "./catalog-store.js";
import { expiryPlan, type ExpiryPaper } from "./expiry.js";

const LICENCE_TYPES = new Set(["driving_licence", "rental_licence"]);

export async function purgeIdDocuments(
  stores: CatalogStores,
  now: Date,
  retentionDays: number,
  openOwnerIds: ReadonlySet<string>,
  removeFile: (fileKey: string) => Promise<void>,
): Promise<number> {
  const cutoff = now.getTime() - retentionDays * 86_400_000;
  const documents = await stores.documents.list();
  let removed = 0;
  for (const document of documents) {
    if (!LICENCE_TYPES.has(document.type)) continue;
    if (!document.consentGivenAt || document.consentGivenAt.getTime() >= cutoff) continue;
    if (openOwnerIds.has(document.ownerId)) continue;
    await removeFile(document.fileKey);
    await stores.documents.remove(document.id);
    removed += 1;
  }
  return removed;
}

export async function applyExpiry(
  stores: CatalogStores,
  now: Date,
  warnDays: readonly number[],
): Promise<{ warnings: number; hidden: number }> {
  const documents = await stores.documents.listApproved();
  const vehicles = await stores.vehicles.list();
  const papers: ExpiryPaper[] = [];
  for (const document of documents) {
    const link = await linkPaper(stores, document, vehicles);
    papers.push({
      id: document.id,
      ownerUserId: link.ownerUserId,
      type: document.type,
      expiresAt: document.expiresAt,
      reviewStatus: document.reviewStatus,
      warningsSent: document.warningsSent,
      vehicleId: link.vehicleId,
      partnerId: link.partnerId,
    });
  }
  const plan = expiryPlan({ now, warnDays, papers, vehicles });
  for (const warning of plan.warnings) {
    await stores.notifications.insert({
      userId: warning.userId,
      title: warning.title,
      body: warning.body,
    });
    await stores.documents.markWarned(warning.documentId, warning.warnDay);
    await stores.audits.insert({
      actorId: null,
      action: "document.expiry_warning",
      targetType: "document",
      targetId: warning.documentId,
      at: now,
      reason: warning.body,
    });
  }
  for (const id of plan.hideVehicleIds) {
    await stores.vehicles.setListed(id, false);
    await stores.audits.insert({
      actorId: null,
      action: "vehicle.hide_expired",
      targetType: "vehicle",
      targetId: id,
      at: now,
      reason: "A required document has expired",
    });
  }
  return { warnings: plan.warnings.length, hidden: plan.hideVehicleIds.length };
}

async function linkPaper(
  stores: CatalogStores,
  document: { ownerType: string; ownerId: string },
  vehicles: { id: string; partnerId: string }[],
): Promise<{ ownerUserId: string; vehicleId?: string; partnerId?: string }> {
  if (document.ownerType === "user") return { ownerUserId: document.ownerId };
  if (document.ownerType === "partner") {
    const partner = await stores.partners.findById(document.ownerId);
    return { ownerUserId: partner?.userId ?? "", partnerId: document.ownerId };
  }
  const vehicle = vehicles.find((item) => item.id === document.ownerId);
  const partner = vehicle ? await stores.partners.findById(vehicle.partnerId) : null;
  return {
    ownerUserId: partner?.userId ?? "",
    vehicleId: document.ownerId,
    partnerId: vehicle?.partnerId,
  };
}
