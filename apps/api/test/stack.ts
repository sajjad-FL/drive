import { createCatalogService } from "../src/domain/catalog.js";
import { MemoryCatalog } from "../src/domain/catalog-memory.js";
import type { Env } from "../src/config/env.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { createUploadService } from "../src/storage/uploads.js";

export function testCatalog(env: Env) {
  return {
    catalog: createCatalogService(new MemoryCatalog()),
    uploads: createUploadService(new MemoryObjectStorage(), {
      maxBytes: env.MAX_UPLOAD_BYTES,
      expiresIn: env.PRESIGN_TTL_SECONDS,
    }),
  };
}
