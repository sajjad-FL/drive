import type { Role } from "@drivekhom/shared";
import { CustomerProfile, User } from "../models/identity.js";
import { AdminFactor, AuthSession, OtpChallenge } from "../models/auth.js";
import type { SmsSender } from "./sms.js";
import { authPolicy, secretsFromEnv } from "./secrets.js";
import { AuthService } from "./service.js";
import type {
  Account,
  AdminFactorRecord,
  AdminFactorStore,
  AuthStores,
  OtpRecord,
  OtpStore,
  PasswordSecret,
  SessionRecord,
  SessionStore,
  UserStore,
} from "./types.js";
import type { Env } from "../config/env.js";

export function createMongoAuth(env: Env, sms: SmsSender): AuthService {
  return new AuthService(mongoAuthStores(), sms, authPolicy(env), secretsFromEnv(env));
}

export function mongoAuthStores(): AuthStores {
  return {
    users: new MongoUserStore(),
    otp: new MongoOtpStore(),
    sessions: new MongoSessionStore(),
    factors: new MongoFactorStore(),
  };
}

class MongoUserStore implements UserStore {
  async findById(id: string): Promise<Account | null> {
    const doc = await User.findById(id).lean();
    return accountFrom(doc);
  }

  async findByPhone(phone: string): Promise<Account | null> {
    const doc = await User.findOne({ phone }).lean();
    return accountFrom(doc);
  }

  async createCustomer(phone: string): Promise<Account> {
    try {
      const doc = await User.create({
        phone,
        name: "Customer",
        role: "customer",
        status: "active",
      });
      try {
        await CustomerProfile.create({ userId: doc._id, city: "Guwahati" });
      } catch (error: unknown) {
        await User.deleteOne({ _id: doc._id });
        throw error;
      }
      return mustAccount(doc);
    } catch (error: unknown) {
      if (!isDuplicate(error)) throw error;
      const existing = await this.findByPhone(phone);
      if (existing) return existing;
      throw error;
    }
  }

  async createWithPassword(
    phone: string,
    name: string,
    secret: PasswordSecret,
  ): Promise<Account> {
    let doc;
    try {
      doc = await User.create({
        phone,
        name,
        role: "customer",
        status: "active",
        passwordHash: secret.hash,
        passwordSalt: secret.salt,
      });
    } catch (error: unknown) {
      if (isDuplicate(error)) throw new Error("duplicate phone", { cause: error });
      throw error;
    }
    try {
      await CustomerProfile.create({ userId: doc._id, city: "Guwahati" });
    } catch (error: unknown) {
      await User.deleteOne({ _id: doc._id });
      throw error;
    }
    return mustAccount(doc);
  }

  async passwordOf(id: string): Promise<PasswordSecret | null> {
    const doc = await User.findById(id).select("+passwordHash +passwordSalt").lean();
    const hash = (doc as { passwordHash?: unknown } | null)?.passwordHash;
    const salt = (doc as { passwordSalt?: unknown } | null)?.passwordSalt;
    return typeof hash === "string" && typeof salt === "string" ? { hash, salt } : null;
  }

  async setPassword(id: string, secret: PasswordSecret): Promise<void> {
    const result = await User.updateOne(
      { _id: id },
      { $set: { passwordHash: secret.hash, passwordSalt: secret.salt } },
    );
    if (result.matchedCount !== 1) throw new Error("account missing");
  }

  async createAdmin(phone: string, name: string): Promise<Account> {
    const doc = await User.create({
      phone,
      name,
      role: "admin",
      status: "active",
      verificationStatus: "approved",
    });
    return mustAccount(doc);
  }

  async deleteById(id: string): Promise<void> {
    await User.deleteOne({ _id: id });
    await CustomerProfile.deleteOne({ userId: id });
  }

  async erase(id: string, phone: string): Promise<void> {
    const result = await User.updateOne(
      { _id: id },
      {
        $set: { phone, name: "Deleted", status: "suspended" },
        $unset: { expoPushToken: 1, passwordHash: 1, passwordSalt: 1 },
      },
    );
    if (result.matchedCount !== 1) throw new Error("account missing");
    await CustomerProfile.deleteOne({ userId: id });
  }
}

class MongoOtpStore implements OtpStore {
  async insert(record: OtpRecord): Promise<void> {
    await OtpChallenge.create(otpDoc(record));
  }

  async save(record: OtpRecord): Promise<void> {
    const update = record.mfaJti
      ? { $set: { mfaJti: record.mfaJti, mfaExpiresAt: record.mfaExpiresAt } }
      : {
          $set: { mfaExpiresAt: record.mfaExpiresAt },
          $unset: { mfaJti: "" as const },
        };
    const result = await OtpChallenge.updateOne({ _id: record.id }, update);
    if (result.matchedCount !== 1) throw new Error("OTP challenge missing");
  }

  async takeAttempt(id: string, max: number): Promise<OtpRecord | null> {
    const doc = await OtpChallenge.findOneAndUpdate(
      { _id: id, attempts: { $lt: max }, consumedAt: null },
      { $inc: { attempts: 1 } },
      { returnDocument: "after" },
    ).lean();
    return otpFrom(doc);
  }

  async consume(id: string, at: Date, kind: "otp" | "mfa" = "otp"): Promise<boolean> {
    const field = kind === "mfa" ? "mfaUsedAt" : "consumedAt";
    const doc = await OtpChallenge.findOneAndUpdate(
      { _id: id, [field]: null },
      { $set: { [field]: at } },
      { returnDocument: "after" },
    ).lean();
    return doc !== null;
  }

  async takeTotpAttempt(id: string, max: number): Promise<OtpRecord | null> {
    const doc = await OtpChallenge.findOneAndUpdate(
      { _id: id, totpAttempts: { $lt: max }, mfaUsedAt: null },
      { $inc: { totpAttempts: 1 } },
      { returnDocument: "after" },
    ).lean();
    return otpFrom(doc);
  }

  async deletePhone(phone: string): Promise<void> {
    await OtpChallenge.deleteMany({ phone });
  }

  async latest(phone: string): Promise<OtpRecord | null> {
    const doc = await OtpChallenge.findOne({ phone }).sort({ createdAt: -1 }).lean();
    return otpFrom(doc);
  }

  async findByMfaJti(jti: string): Promise<OtpRecord | null> {
    const doc = await OtpChallenge.findOne({ mfaJti: jti }).lean();
    return otpFrom(doc);
  }

  async countSince(phone: string, since: Date): Promise<number> {
    return OtpChallenge.countDocuments({ phone, createdAt: { $gte: since } });
  }
}

class MongoSessionStore implements SessionStore {
  async insert(record: SessionRecord): Promise<void> {
    await AuthSession.create({
      _id: record.id,
      userId: record.userId,
      familyId: record.familyId,
      tokenHash: record.tokenHash,
      expiresAt: record.expiresAt,
      revokedAt: record.revokedAt,
      createdAt: record.createdAt,
    });
  }

  async findByHash(tokenHash: string): Promise<SessionRecord | null> {
    const doc = await AuthSession.findOne({ tokenHash }).lean();
    if (!doc) return null;
    return {
      id: String(doc._id),
      userId: String(doc.userId),
      familyId: doc.familyId,
      tokenHash: doc.tokenHash,
      expiresAt: doc.expiresAt,
      revokedAt: doc.revokedAt ?? null,
      createdAt: doc.createdAt,
    };
  }

  async revokeIfActive(id: string, at: Date): Promise<boolean> {
    const result = await AuthSession.updateOne(
      { _id: id, revokedAt: null },
      { $set: { revokedAt: at } },
    );
    return result.modifiedCount === 1;
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await AuthSession.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: at } },
    );
  }

  async revokeUser(userId: string, at: Date): Promise<void> {
    await AuthSession.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: at } },
    );
  }
}

class MongoFactorStore implements AdminFactorStore {
  async insert(record: AdminFactorRecord): Promise<void> {
    await AdminFactor.create(record);
  }

  async findByUserId(userId: string): Promise<AdminFactorRecord | null> {
    const doc = await AdminFactor.findOne({ userId }).lean();
    if (!doc) return null;
    return {
      userId: String(doc.userId),
      iv: doc.iv,
      tag: doc.tag,
      ciphertext: doc.ciphertext,
    };
  }
}

function accountFrom(doc: unknown): Account | null {
  if (!isUserDoc(doc)) return null;
  return {
    id: String(doc._id),
    phone: doc.phone,
    name: doc.name,
    role: doc.role,
    status: doc.status,
  };
}

function mustAccount(doc: {
  _id: unknown;
  phone: string;
  name: string;
  role: Role;
  status: Account["status"];
}): Account {
  return {
    id: String(doc._id),
    phone: doc.phone,
    name: doc.name,
    role: doc.role,
    status: doc.status,
  };
}

function isUserDoc(doc: unknown): doc is {
  _id: unknown;
  phone: string;
  name: string;
  role: Role;
  status: Account["status"];
} {
  if (typeof doc !== "object" || doc === null) return false;
  const record = doc as Record<string, unknown>;
  return (
    typeof record.phone === "string" &&
    typeof record.name === "string" &&
    (record.role === "customer" ||
      record.role === "partner" ||
      record.role === "admin") &&
    (record.status === "active" || record.status === "suspended")
  );
}

function otpDoc(record: OtpRecord) {
  return {
    _id: record.id,
    ...otpFields(record),
    ...(record.mfaJti ? { mfaJti: record.mfaJti } : {}),
  };
}

function otpFields(record: OtpRecord) {
  return {
    phone: record.phone,
    codeHash: record.codeHash,
    salt: record.salt,
    expiresAt: record.expiresAt,
    attempts: record.attempts,
    totpAttempts: record.totpAttempts,
    consumedAt: record.consumedAt,
    mfaExpiresAt: record.mfaExpiresAt,
    mfaUsedAt: record.mfaUsedAt,
    createdAt: record.createdAt,
  };
}

function otpFrom(doc: unknown): OtpRecord | null {
  if (typeof doc !== "object" || doc === null) return null;
  const record = doc as Record<string, unknown>;
  if (typeof record.phone !== "string" || typeof record.codeHash !== "string")
    return null;
  if (typeof record.salt !== "string" || !(record.expiresAt instanceof Date)) return null;
  if (!(record.createdAt instanceof Date)) return null;
  return {
    id: String(record._id),
    phone: record.phone,
    codeHash: record.codeHash,
    salt: record.salt,
    expiresAt: record.expiresAt,
    attempts: typeof record.attempts === "number" ? record.attempts : 0,
    totpAttempts: typeof record.totpAttempts === "number" ? record.totpAttempts : 0,
    consumedAt: record.consumedAt instanceof Date ? record.consumedAt : null,
    mfaJti: typeof record.mfaJti === "string" ? record.mfaJti : null,
    mfaExpiresAt: record.mfaExpiresAt instanceof Date ? record.mfaExpiresAt : null,
    mfaUsedAt: record.mfaUsedAt instanceof Date ? record.mfaUsedAt : null,
    createdAt: record.createdAt,
  };
}

function isDuplicate(error: unknown): boolean {
  return (
    typeof error === "object" && error !== null && "code" in error && error.code === 11000
  );
}
