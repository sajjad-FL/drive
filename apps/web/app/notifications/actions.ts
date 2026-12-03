"use server";

import { authed } from "../../lib/authed";

export type Notice = {
  id: string;
  title: string;
  body: string;
  href: string;
  read: boolean;
  createdAt: string;
};

export async function loadNotifications(): Promise<
  { ok: true; notices: Notice[] } | { ok: false; error: string }
> {
  const result = await authed("/notifications", "GET");
  if (!result.ok) return result;
  const notices = readNotices(result.body);
  if (!notices) return { ok: false, error: "The updates could not be read." };
  return { ok: true, notices };
}

export async function markNotificationsRead(ids: string[]): Promise<void> {
  const safe = ids.filter((id) => /^[a-f0-9]{24}$/.test(id));
  if (safe.length === 0) return;
  await authed("/notifications/read", "POST", { ids: safe });
}

function readNotices(body: unknown): Notice[] | null {
  if (!isRecord(body) || !Array.isArray(body.notifications)) return null;
  const notices: Notice[] = [];
  for (const row of body.notifications) {
    if (!isRecord(row)) return null;
    if (
      typeof row.id !== "string" ||
      typeof row.title !== "string" ||
      typeof row.body !== "string"
    ) {
      return null;
    }
    notices.push({
      id: row.id,
      title: row.title,
      body: row.body,
      href: typeof row.href === "string" ? row.href : "",
      read: row.read === true,
      createdAt: typeof row.createdAt === "string" ? row.createdAt : "",
    });
  }
  return notices;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
