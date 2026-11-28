import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import {
  bucketCorsRules,
  createR2Storage,
  responseContentType,
} from "../src/storage/r2.js";
import { MemoryObjectStorage } from "../src/storage/memory.js";
import { PHOTO_WIDTHS, publishPhoto } from "../src/storage/photos.js";
import { createUploadService } from "../src/storage/uploads.js";
import { testEnv } from "./env-fixture.js";

const env = loadEnv(testEnv);
const actor = { userId: "user-1", role: "customer" as const, phone: "+919100000001" };

describe("private uploads", () => {
  it("signs a 5-minute PUT on the R2 S3 endpoint, including the content type", async () => {
    const storage = createR2Storage(env);
    const url = new URL(
      await storage.presignPut({
        bucket: "private",
        key: "documents/user-1/file.jpg",
        contentType: "image/jpeg",
        contentLength: 1200,
        expiresIn: env.PRESIGN_TTL_SECONDS,
      }),
    );
    expect(url.hostname.endsWith(".r2.cloudflarestorage.com")).toBe(true);
    expect(url.hostname).not.toBe(new URL(env.PUBLIC_PHOTO_BASE_URL).hostname);
    expect(url.searchParams.get("X-Amz-Expires")).toBe(String(env.PRESIGN_TTL_SECONDS));
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-type");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-length");
  });

  it("signs a public photo read on the public bucket", async () => {
    const storage = createR2Storage(env);
    const url = new URL(
      await storage.presignGet("photos/user-1/a.jpg", env.PRESIGN_TTL_SECONDS, "public"),
    );
    expect(url.hostname.startsWith(`${env.R2_PUBLIC_BUCKET}.`)).toBe(true);
    expect(url.hostname.endsWith(".r2.cloudflarestorage.com")).toBe(true);
    expect(url.pathname).toBe("/photos/user-1/a.jpg");
    expect(url.searchParams.get("response-content-type")).toBe("image/jpeg");
  });

  it("uses a random key and rejects the wrong type or an oversized object", async () => {
    const storage = new MemoryObjectStorage();
    const uploads = createUploadService(storage, {
      maxBytes: env.MAX_UPLOAD_BYTES,
      expiresIn: env.PRESIGN_TTL_SECONDS,
    });
    const first = await uploads.presignDocument(actor, "image/jpeg", 1000);
    const second = await uploads.presignDocument(actor, "image/jpeg", 1000);
    expect(first.fileKey).not.toBe(second.fileKey);
    expect(first.fileKey.startsWith(`documents/${actor.userId}/`)).toBe(true);
    expect(first.headers["Content-Type"]).toBe("image/jpeg");
    await expect(
      uploads.presignDocument(actor, "text/plain", 1000),
    ).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(
      uploads.presignDocument(actor, "image/jpeg", env.MAX_UPLOAD_BYTES + 1),
    ).rejects.toMatchObject({ statusCode: 400 });

    await storage.write(
      "private",
      first.fileKey,
      Buffer.from("not-a-real-check"),
      "text/plain",
    );
    await expect(
      uploads.assertDocument(actor, first.fileKey, "image/jpeg"),
    ).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(await storage.head("private", first.fileKey)).toBeNull();

    const jpeg = await uploads.presignDocument(actor, "image/jpeg", 4);
    await storage.write("private", jpeg.fileKey, Buffer.from("not-a-jpeg"), "image/jpeg");
    await expect(
      uploads.assertDocument(actor, jpeg.fileKey, "image/jpeg"),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await storage.head("private", jpeg.fileKey)).toBeNull();

    const real = await uploads.presignDocument(actor, "image/jpeg", 4);
    await storage.write(
      "private",
      real.fileKey,
      Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      "image/jpeg",
    );
    await uploads.assertDocument(actor, real.fileKey, "image/jpeg");
    expect(await storage.head("private", real.fileKey)).not.toBeNull();
    const url = await storage.presignGet(real.fileKey, 60);
    expect(url).toContain("response-content-type=image%2Fjpeg");
    expect(responseContentType(undefined)).toBe("application/octet-stream");
    expect(responseContentType("")).toBe("application/octet-stream");
  });

  it("allows only the configured web origins in bucket CORS", () => {
    const rules = bucketCorsRules(env.corsOrigins);
    expect(rules[0]?.AllowedOrigins).toEqual(env.corsOrigins);
    expect(rules[0]?.AllowedOrigins).not.toContain("*");
    expect(rules[0]?.AllowedMethods).toEqual(expect.arrayContaining(["PUT", "GET"]));
    expect(rules[0]?.AllowedHeaders).toEqual(
      expect.arrayContaining(["content-type", "content-length"]),
    );
  });
});

describe("public photos", () => {
  it("strips location metadata and writes the fixed thumbnail widths", async () => {
    const wide = await sharp({
      create: {
        width: 1600,
        height: 900,
        channels: 3,
        background: { r: 20, g: 40, b: 60 },
      },
    })
      .jpeg()
      .toBuffer();
    const tagged = await sharp(wide)
      .withMetadata({ exif: { IFD0: { ImageDescription: "GPS-SECRET-LOCATION" } } })
      .toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeTruthy();

    const storage = new MemoryObjectStorage();
    const published = await publishPhoto(tagged, actor.userId, storage);
    expect(published.key.startsWith(`photos/${actor.userId}/`)).toBe(true);
    expect(published.thumbnails.map((thumb) => thumb.width)).toEqual([...PHOTO_WIDTHS]);

    const original = await storage.read("public", published.key);
    const metadata = await sharp(original).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(original.toString("latin1")).not.toContain("GPS-SECRET-LOCATION");
    const medium = published.thumbnails.find((thumb) => thumb.width === PHOTO_WIDTHS[0]);
    expect(medium).toBeTruthy();
    if (!medium) return;
    expect((await sharp(await storage.read("public", medium.key)).metadata()).width).toBe(
      PHOTO_WIDTHS[0],
    );
    expect(
      new URL(`https://photos.drivekhom.test/${published.key}`).hostname,
    ).not.toContain("r2.cloudflarestorage.com");
  });
});
