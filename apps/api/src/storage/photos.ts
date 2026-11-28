import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { HttpError } from "../http/errors.js";
import type { ObjectStorage } from "./r2.js";

export const PHOTO_WIDTHS = [480, 960, 1440] as const;

// ponytail: 16 megapixel cap; raise if a real shop photo is rejected
const SHARP_LIMITS = { limitInputPixels: 16_000_000, failOn: "error" as const };

export type PublishedPhoto = {
  key: string;
  thumbnails: { width: number; key: string }[];
};

export async function publishPhoto(
  body: Buffer,
  userId: string,
  storage: ObjectStorage,
): Promise<PublishedPhoto> {
  const metadata = await sharp(body, SHARP_LIMITS).metadata();
  if (metadata.format !== "jpeg" && metadata.format !== "png") {
    throw new HttpError(400, "Upload a JPEG or PNG photo");
  }

  const id = randomUUID();
  const stem = `photos/${userId}/${id}`;
  const key = `${stem}.jpg`;
  const original = await sharp(body, SHARP_LIMITS)
    .rotate()
    .jpeg({ quality: 85 })
    .toBuffer();
  await storage.write("public", key, original, "image/jpeg");

  const thumbnails: { width: number; key: string }[] = [];
  for (const width of PHOTO_WIDTHS) {
    const thumb = await sharp(body, SHARP_LIMITS)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    const thumbKey = `${stem}-w${width}.jpg`;
    await storage.write("public", thumbKey, thumb, "image/jpeg");
    thumbnails.push({ width, key: thumbKey });
  }
  return { key, thumbnails };
}

export function thumbnailKey(key: string, width: number): string {
  const dot = key.lastIndexOf(".");
  const stem = dot === -1 ? key : key.slice(0, dot);
  return `${stem}-w${width}.jpg`;
}

export function photoLinks(baseUrl: string, key: string) {
  const base = baseUrl.replace(/\/$/, "");
  return {
    key,
    url: `${base}/${key}`,
    thumbnails: PHOTO_WIDTHS.map((width) => ({
      width,
      key: thumbnailKey(key, width),
      url: `${base}/${thumbnailKey(key, width)}`,
    })),
  };
}
