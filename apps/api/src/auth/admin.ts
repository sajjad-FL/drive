import { randomBytes } from "node:crypto";
import { z } from "zod";
import { encryptSecret, otpauthUri } from "./crypto.js";
import type { AdminFactorStore, UserStore } from "./types.js";

const inputSchema = z.object({
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/, "Phone must be E.164, like +919876543210"),
  name: z.string().trim().min(1).max(80),
});

export async function provisionAdmin(
  raw: { phone: string; name: string },
  users: UserStore,
  factors: AdminFactorStore,
  encryptionKey: Buffer,
): Promise<{ otpauthUrl: string }> {
  const input = inputSchema.parse(raw);
  const existing = await users.findByPhone(input.phone);
  if (existing) {
    throw new Error(`An account already uses ${input.phone}`);
  }

  const secret = randomBytes(20);
  const account = await users.createAdmin(input.phone, input.name);
  try {
    await factors.insert({
      userId: account.id,
      ...encryptSecret(secret, encryptionKey),
    });
  } catch (error: unknown) {
    await users.deleteById(account.id);
    throw error;
  }

  return { otpauthUrl: otpauthUri(input.phone, secret) };
}
