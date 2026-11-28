import * as ImagePicker from "expo-image-picker";
import { ApiError, apiJson } from "@/auth/api";
import { t } from "@/i18n";

export type Shot = { blob: Blob; contentType: string };

type Progress = {
  onProgress: (fraction: number) => void;
  onRetry: () => void;
};

// ponytail: picker quality 0.4 compresses. The API resizes listing photos again. Add expo-image-manipulator if handover photos must be resized on the phone.
export async function captureCompressed(): Promise<Shot | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) return null;
  const shot = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 0.4,
    exif: false,
  });
  if (shot.canceled || !shot.assets[0]) return null;
  const asset = shot.assets[0];
  const contentType = asset.mimeType === "image/png" ? "image/png" : "image/jpeg";
  const file = await fetch(asset.uri);
  return { blob: await file.blob(), contentType };
}

export function uploadPrivate(shot: Shot, progress: Progress): Promise<string> {
  return send("/uploads/documents", shot, progress);
}

export async function uploadPublic(shot: Shot, progress: Progress): Promise<string> {
  const fileKey = await send("/uploads/photos", shot, progress);
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const finished = record(
        await apiJson("/uploads/photos/finish", {
          method: "POST",
          auth: true,
          body: { fileKey, contentType: shot.contentType },
        }),
      );
      if (!finished || typeof finished.key !== "string") {
        throw new ApiError(t("somethingWrong"), 200);
      }
      return finished.key;
    } catch (error) {
      last = error;
      const lost = error instanceof ApiError && (error.offline || error.status === 0);
      if (!lost || attempt === 2) throw error;
      progress.onRetry();
    }
  }
  throw last instanceof Error ? last : new ApiError(t("somethingWrong"), 0, true);
}

async function send(
  path: "/uploads/documents" | "/uploads/photos",
  shot: Shot,
  progress: Progress,
) {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const ticket = await presign(path, shot);
      await putBlob(ticket.uploadUrl, ticket.headers, shot.blob, progress.onProgress);
      return ticket.fileKey;
    } catch (error) {
      last = error;
      const lost = error instanceof ApiError && (error.offline || error.status === 0);
      if (!lost || attempt === 2) throw error;
      progress.onRetry();
    }
  }
  throw last instanceof Error ? last : new ApiError(t("somethingWrong"), 0, true);
}

async function presign(path: string, shot: Shot) {
  const ticket = readTicket(
    await apiJson(path, {
      method: "POST",
      auth: true,
      body: { contentType: shot.contentType, byteLength: shot.blob.size },
    }),
  );
  if (!ticket) throw new ApiError(t("somethingWrong"), 200);
  return ticket;
}

function putBlob(
  url: string,
  headers: Record<string, string>,
  blob: Blob,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0)
        onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new ApiError(t("somethingWrong"), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError(t("offline"), 0, true));
    xhr.send(blob);
  });
}

function readTicket(value: unknown): {
  fileKey: string;
  uploadUrl: string;
  headers: Record<string, string>;
} | null {
  const row = record(value);
  const headers = record(row?.headers);
  if (
    !row ||
    typeof row.fileKey !== "string" ||
    typeof row.uploadUrl !== "string" ||
    !headers
  ) {
    return null;
  }
  const safe: Record<string, string> = {};
  for (const [key, item] of Object.entries(headers)) {
    if (typeof item !== "string") return null;
    safe[key] = item;
  }
  return { fileKey: row.fileKey, uploadUrl: row.uploadUrl, headers: safe };
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}
