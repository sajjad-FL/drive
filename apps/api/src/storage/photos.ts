import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { HttpError } from "../http/errors.js";
import type { ObjectStorage } from "./r2.js";

export const PHOTO_WIDTHS = [480, 960, 1440] as const;

// Phone cameras go up to 200 megapixels. The web shrinks photos before upload, but the
// app and older pages may not, so allow full-size phone photos here.
const SHARP_LIMITS = { limitInputPixels: 210_000_000, failOn: "error" as const };

/** Longest side of the stored photo. Pages never show a vehicle photo bigger than this. */
const MAX_EDGE = 2560;

export type PublishedPhoto = {
  key: string;
  thumbnails: { width: number; key: string }[];
};

export async function publishPhoto(
  body: Buffer,
  userId: string,
  storage: ObjectStorage,
): Promise<PublishedPhoto> {
  let original: Buffer;
  try {
    const metadata = await sharp(body, SHARP_LIMITS).metadata();
    if (metadata.format !== "jpeg" && metadata.format !== "png") {
      throw new HttpError(400, "Upload a JPEG or PNG photo");
    }
    // Shrink once; the thumbnails are cut from this smaller copy.
    original = await sharp(body, SHARP_LIMITS)
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch (error: unknown) {
    if (error instanceof HttpError) throw error;
    // sharp could not read it: too big, broken, or not really an image.
    throw new HttpError(400, "This photo could not be read. Try another photo or a screenshot of it");
  }

  const id = randomUUID();
  const stem = `photos/${userId}/${id}`;
  const key = `${stem}.jpg`;
  await storage.write("public", key, original, "image/jpeg");

  const thumbnails: { width: number; key: string }[] = [];
  for (const width of PHOTO_WIDTHS) {
    const thumb = await sharp(original)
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
