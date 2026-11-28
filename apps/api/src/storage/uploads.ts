import { randomUUID } from "node:crypto";
import { HttpError } from "../http/errors.js";
import type { Actor } from "../auth/service.js";
import { publishPhoto, type PublishedPhoto } from "./photos.js";
import type { ObjectStorage } from "./r2.js";

const DOCUMENT_TYPES = new Set(["image/jpeg", "image/png", "application/pdf"]);
const PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);

export type UploadTicket = {
  fileKey: string;
  uploadUrl: string;
  expiresIn: number;
  headers: { "Content-Type": string; "Content-Length": string };
};

export function createUploadService(
  storage: ObjectStorage,
  limits: { maxBytes: number; expiresIn: number },
) {
  return {
    presignDocument(actor: Actor, contentType: string, byteLength: number) {
      return presign(
        storage,
        limits,
        actor,
        "documents",
        contentType,
        byteLength,
        DOCUMENT_TYPES,
      );
    },
    presignPhoto(actor: Actor, contentType: string, byteLength: number) {
      return presign(
        storage,
        limits,
        actor,
        "staging",
        contentType,
        byteLength,
        PHOTO_TYPES,
      );
    },
    async assertDocument(
      actor: Actor,
      fileKey: string,
      contentType: string,
    ): Promise<void> {
      assertKey(actor, fileKey, "documents");
      await assertObject(storage, "private", fileKey, contentType, limits.maxBytes);
      const body = await storage.read("private", fileKey);
      if (!documentMagic(body, contentType)) {
        await storage.remove("private", fileKey);
        throw new HttpError(400, "Uploaded file type does not match");
      }
    },
    async removePrivate(fileKey: string): Promise<void> {
      if (fileKey.includes("..") || !fileKey.startsWith("documents/")) return;
      await storage.remove("private", fileKey);
    },
    async finishPhoto(
      actor: Actor,
      fileKey: string,
      contentType: string,
    ): Promise<PublishedPhoto> {
      assertKey(actor, fileKey, "staging");
      await assertObject(storage, "private", fileKey, contentType, limits.maxBytes);
      const body = await storage.read("private", fileKey);
      const published = await publishPhoto(body, actor.userId, storage);
      await storage.remove("private", fileKey);
      return published;
    },
    async assertPhoto(actor: Actor, fileKey: string): Promise<void> {
      if (!fileKey.startsWith(`photos/${actor.userId}/`) || fileKey.includes("..")) {
        throw new HttpError(403, "Forbidden");
      }
      await assertObject(storage, "public", fileKey, "image/jpeg", limits.maxBytes);
    },
    presignPrivateGet(fileKey: string, expiresIn: number) {
      return storage.presignGet(fileKey, expiresIn, "private");
    },
  };
}

export type UploadService = ReturnType<typeof createUploadService>;

async function presign(
  storage: ObjectStorage,
  limits: { maxBytes: number; expiresIn: number },
  actor: Actor,
  folder: "documents" | "staging",
  contentType: string,
  byteLength: number,
  allowed: Set<string>,
): Promise<UploadTicket> {
  const type = mediaType(contentType);
  if (!allowed.has(type)) throw new HttpError(400, "This file type is not allowed");
  if (!Number.isInteger(byteLength) || byteLength <= 0 || byteLength > limits.maxBytes) {
    throw new HttpError(400, "File is too large");
  }
  const fileKey = `${folder}/${actor.userId}/${randomUUID()}${extension(type)}`;
  const uploadUrl = await storage.presignPut({
    bucket: "private",
    key: fileKey,
    contentType: type,
    contentLength: byteLength,
    expiresIn: limits.expiresIn,
  });
  return {
    fileKey,
    uploadUrl,
    expiresIn: limits.expiresIn,
    headers: { "Content-Type": type, "Content-Length": String(byteLength) },
  };
}

async function assertObject(
  storage: ObjectStorage,
  bucket: "private" | "public",
  fileKey: string,
  contentType: string,
  maxBytes: number,
): Promise<void> {
  const stored = await storage.head(bucket, fileKey);
  if (!stored) throw new HttpError(400, "Upload the file before saving it");
  if (mediaType(stored.contentType) !== mediaType(contentType)) {
    await storage.remove(bucket, fileKey);
    throw new HttpError(400, "Uploaded file type does not match");
  }
  if (stored.contentLength <= 0 || stored.contentLength > maxBytes) {
    await storage.remove(bucket, fileKey);
    throw new HttpError(400, "Uploaded file is too large");
  }
}

function assertKey(actor: Actor, fileKey: string, folder: string): void {
  const prefix = `${folder}/${actor.userId}/`;
  if (!fileKey.startsWith(prefix) || fileKey.includes("..")) {
    throw new HttpError(403, "Forbidden");
  }
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function documentMagic(body: Buffer, contentType: string): boolean {
  const type = mediaType(contentType);
  if (type === "image/jpeg") {
    return body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  }
  if (type === "image/png") {
    return body.length >= PNG.length && body.subarray(0, PNG.length).equals(PNG);
  }
  if (type === "application/pdf")
    return body.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

function mediaType(value: string): string {
  return value.split(";", 1)[0]?.trim().toLowerCase() ?? "";
}

function extension(contentType: string): string {
  if (contentType === "image/png") return ".png";
  if (contentType === "application/pdf") return ".pdf";
  return ".jpg";
}
