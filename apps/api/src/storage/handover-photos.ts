import type { HandoverPhotos } from "../domain/handover.js";
import { HttpError } from "../http/errors.js";
import type { ObjectStorage } from "./r2.js";

export function createHandoverPhotos(storage: ObjectStorage): HandoverPhotos {
  return {
    async assertPrivateImages(actor, keys) {
      for (const key of keys) {
        if (!key.startsWith(`documents/${actor.userId}/`) || key.includes("..")) {
          throw new HttpError(400, "Photos must be private uploads");
        }
        const stored = await storage.head("private", key);
        if (!stored) throw new HttpError(400, "Upload the file before saving it");
        const type = stored.contentType.split(";")[0]?.trim();
        if (type !== "image/jpeg" && type !== "image/png") {
          throw new HttpError(400, "Photos must be JPEG or PNG");
        }
      }
    },
  };
}
