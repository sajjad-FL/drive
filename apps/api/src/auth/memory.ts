import { randomUUID } from "node:crypto";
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

export class MemoryAuthStores implements AuthStores {
  private readonly userRows = new MemoryUserStore();
  private readonly otpRows = new MemoryOtpStore();
  private readonly sessionRows = new MemorySessionStore();
  private readonly factorRows = new MemoryFactorStore();

  readonly users: UserStore & {
    add(account: Account): void;
    setStatus(phone: string, status: Account["status"]): void;
  } = this.userRows;
  readonly otp: OtpStore = this.otpRows;
  readonly sessions: SessionStore = this.sessionRows;
  readonly factors: AdminFactorStore = this.factorRows;

  clear(): void {
    this.userRows.clear();
    this.otpRows.clear();
    this.sessionRows.clear();
    this.factorRows.clear();
  }
}

class MemoryUserStore implements UserStore {
  private rows: Account[] = [];
  private secrets = new Map<string, PasswordSecret>();

  async createWithPassword(
    phone: string,
    name: string,
    secret: PasswordSecret,
  ): Promise<Account> {
    if (this.rows.some((row) => row.phone === phone)) {
      throw new Error("duplicate phone");
    }
    const account: Account = {
      id: randomUUID(),
      phone,
      name,
      role: "customer",
      status: "active",
    };
    this.rows.push(account);
    this.secrets.set(account.id, { ...secret });
    return { ...account };
  }

  async passwordOf(id: string): Promise<PasswordSecret | null> {
    const secret = this.secrets.get(id);
    return secret ? { ...secret } : null;
  }

  async setPassword(id: string, secret: PasswordSecret): Promise<void> {
    if (!this.rows.some((row) => row.id === id)) throw new Error("account missing");
    this.secrets.set(id, { ...secret });
  }

  async findById(id: string): Promise<Account | null> {
    return copy(this.rows.find((row) => row.id === id));
  }

  async findByPhone(phone: string): Promise<Account | null> {
    return copy(this.rows.find((row) => row.phone === phone));
  }

  async createCustomer(phone: string): Promise<Account> {
    if (this.rows.some((row) => row.phone === phone)) {
      throw new Error("duplicate phone");
    }
    const account: Account = {
      id: randomUUID(),
      phone,
      name: "Customer",
      role: "customer",
      status: "active",
    };
    this.rows.push(account);
    return { ...account };
  }

  async createAdmin(phone: string, name: string): Promise<Account> {
    if (this.rows.some((row) => row.phone === phone)) {
      throw new Error("duplicate phone");
    }
    const account: Account = {
      id: randomUUID(),
      phone,
      name,
      role: "admin",
      status: "active",
    };
    this.rows.push(account);
    return { ...account };
  }

  async deleteById(id: string): Promise<void> {
    this.rows = this.rows.filter((row) => row.id !== id);
  }

  async erase(id: string, phone: string): Promise<void> {
    const row = this.rows.find((item) => item.id === id);
    if (!row) throw new Error("account missing");
    row.phone = phone;
    row.name = "Deleted";
    row.status = "suspended";
    this.secrets.delete(id);
  }

  add(account: Account): void {
    this.rows.push({ ...account });
  }

  setStatus(phone: string, status: Account["status"]): void {
    const row = this.rows.find((item) => item.phone === phone);
    if (!row) throw new Error("account missing");
    row.status = status;
  }

  clear(): void {
    this.rows = [];
    this.secrets.clear();
  }
}

class MemoryOtpStore implements OtpStore {
  private rows: OtpRecord[] = [];

  async insert(record: OtpRecord): Promise<void> {
    this.rows.push({ ...record });
  }

  async save(record: OtpRecord): Promise<void> {
    const row = this.rows.find((item) => item.id === record.id);
    if (!row) throw new Error("OTP challenge missing");
    row.mfaJti = record.mfaJti;
    row.mfaExpiresAt = record.mfaExpiresAt;
  }

  async takeAttempt(id: string, max: number): Promise<OtpRecord | null> {
    const row = this.rows.find((item) => item.id === id);
    if (!row || row.consumedAt || row.attempts >= max) return null;
    row.attempts += 1;
    return copy(row);
  }

  async consume(id: string, at: Date, kind: "otp" | "mfa" = "otp"): Promise<boolean> {
    const row = this.rows.find((item) => item.id === id);
    if (!row) return false;
    if (kind === "mfa") {
      if (row.mfaUsedAt) return false;
      row.mfaUsedAt = at;
      return true;
    }
    if (row.consumedAt) return false;
    row.consumedAt = at;
    return true;
  }

  async takeTotpAttempt(id: string, max: number): Promise<OtpRecord | null> {
    const row = this.rows.find((item) => item.id === id);
    if (!row || row.mfaUsedAt || row.totpAttempts >= max) return null;
    row.totpAttempts += 1;
    return copy(row);
  }

  async deletePhone(phone: string): Promise<void> {
    this.rows = this.rows.filter((row) => row.phone !== phone);
  }

  async latest(phone: string): Promise<OtpRecord | null> {
    const matches = this.rows
      .filter((row) => row.phone === phone)
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
    return copy(matches[0]);
  }

  async findByMfaJti(jti: string): Promise<OtpRecord | null> {
    return copy(this.rows.find((row) => row.mfaJti === jti));
  }

  async countSince(phone: string, since: Date): Promise<number> {
    return this.rows.filter(
      (row) => row.phone === phone && row.createdAt.getTime() >= since.getTime(),
    ).length;
  }

  clear(): void {
    this.rows = [];
  }
}

class MemorySessionStore implements SessionStore {
  private rows: SessionRecord[] = [];

  async insert(record: SessionRecord): Promise<void> {
    this.rows.push({ ...record });
  }

  async findByHash(tokenHash: string): Promise<SessionRecord | null> {
    return copy(this.rows.find((row) => row.tokenHash === tokenHash));
  }

  async revokeIfActive(id: string, at: Date): Promise<boolean> {
    const row = this.rows.find((item) => item.id === id);
    if (!row || row.revokedAt) return false;
    row.revokedAt = at;
    return true;
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    for (const row of this.rows) {
      if (row.familyId === familyId && !row.revokedAt) row.revokedAt = at;
    }
  }

  async revokeUser(userId: string, at: Date): Promise<void> {
    for (const row of this.rows) {
      if (row.userId === userId && !row.revokedAt) row.revokedAt = at;
    }
  }

  clear(): void {
    this.rows = [];
  }
}

class MemoryFactorStore implements AdminFactorStore {
  private rows: AdminFactorRecord[] = [];

  async insert(record: AdminFactorRecord): Promise<void> {
    if (this.rows.some((row) => row.userId === record.userId)) {
      throw new Error("duplicate factor");
    }
    this.rows.push({ ...record });
  }

  async findByUserId(userId: string): Promise<AdminFactorRecord | null> {
    return copy(this.rows.find((row) => row.userId === userId));
  }

  clear(): void {
    this.rows = [];
  }
}

function copy<T>(value: T | undefined): T | null {
  if (value === undefined) return null;
  return { ...value };
}
