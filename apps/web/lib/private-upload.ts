"use client";

import { presignUpload } from "../app/account/actions";

/** Longest side of a vehicle photo after shrinking. The site never shows one bigger. */
const PHOTO_EDGE = 2560;

/**
 * Phone cameras shoot 12 to 200 megapixels. Shrink the photo in the browser so the upload
 * is quick on mobile data and the server never gets a huge image. If the browser can't
 * read the photo, the original goes up as it is.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 3_000_000) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.88),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

/**
 * Puts a paper (photo or PDF) in private storage for the signed-in person.
 * Photos are shrunk first: phone photos can pass the upload limit.
 */
export async function uploadPrivate(
  picked: File,
): Promise<{ fileKey: string; contentType: string }> {
  const file =
    picked.type === "image/jpeg" || picked.type === "image/png"
      ? await shrinkPhoto(picked)
      : picked;
  if (
    file.type !== "image/jpeg" &&
    file.type !== "image/png" &&
    file.type !== "application/pdf"
  ) {
    throw new Error("Use a JPEG, PNG, or PDF");
  }
  const ticket = await presignUpload({
    kind: "documents",
    contentType: file.type,
    byteLength: file.size,
  });
  if (!ticket.ok || !ticket.data) {
    throw new Error(ticket.ok ? "Unexpected upload response" : ticket.error);
  }
  const sent = await fetch(ticket.data.uploadUrl, {
    method: "PUT",
    headers: ticket.data.headers,
    body: file,
  });
  if (!sent.ok) throw new Error("The file did not upload");
  return { fileKey: ticket.data.fileKey, contentType: file.type };
}
