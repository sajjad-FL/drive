import type { Role } from "@drivekhom/shared";

export type Account = {
  id: string;
  phone: string;
  name: string;
  role: Role;
  status: "active" | "suspended";
};

export type OtpRecord = {
  id: string;
  phone: string;
  codeHash: string;
  salt: string;
  expiresAt: Date;
  attempts: number;
  totpAttempts: number;
  consumedAt: Date | null;
  mfaJti: string | null;
  mfaExpiresAt: Date | null;
  mfaUsedAt: Date | null;
  createdAt: Date;
};

export type SessionRecord = {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
};

export type AdminFactorRecord = {
  userId: string;
  iv: string;
  tag: string;
  ciphertext: string;
};

/** A salted password hash. Never the password itself. */
export type PasswordSecret = { hash: string; salt: string };

export interface UserStore {
  findById(id: string): Promise<Account | null>;
  findByPhone(phone: string): Promise<Account | null>;
  createCustomer(phone: string): Promise<Account>;
  /** A new customer with a name and password. Throws "duplicate phone" if taken. */
  createWithPassword(phone: string, name: string, secret: PasswordSecret): Promise<Account>;
  passwordOf(id: string): Promise<PasswordSecret | null>;
  setPassword(id: string, secret: PasswordSecret): Promise<void>;
  createAdmin(phone: string, name: string): Promise<Account>;
  deleteById(id: string): Promise<void>;
  erase(id: string, phone: string): Promise<void>;
}

export interface OtpStore {
  insert(record: OtpRecord): Promise<void>;
  save(record: OtpRecord): Promise<void>;
  latest(phone: string): Promise<OtpRecord | null>;
  findByMfaJti(jti: string): Promise<OtpRecord | null>;
  countSince(phone: string, since: Date): Promise<number>;
  /** Increments attempts only while the code is unused and still under the cap. */
  takeAttempt(id: string, max: number): Promise<OtpRecord | null>;
  /**
   * Claims the code or the authenticator step. A session is issued only when this wins.
   * ponytail: one claim for both flags; split if OTP and TOTP ever expire apart.
   */
  consume(id: string, at: Date, kind?: "otp" | "mfa"): Promise<boolean>;
  takeTotpAttempt(id: string, max: number): Promise<OtpRecord | null>;
  deletePhone(phone: string): Promise<void>;
}

export interface SessionStore {
  insert(record: SessionRecord): Promise<void>;
  findByHash(tokenHash: string): Promise<SessionRecord | null>;
  revokeIfActive(id: string, at: Date): Promise<boolean>;
  revokeFamily(familyId: string, at: Date): Promise<void>;
  revokeUser(userId: string, at: Date): Promise<void>;
}

export interface AdminFactorStore {
  insert(record: AdminFactorRecord): Promise<void>;
  findByUserId(userId: string): Promise<AdminFactorRecord | null>;
}

export type AuthStores = {
  users: UserStore;
  otp: OtpStore;
  sessions: SessionStore;
  factors: AdminFactorStore;
};

export type AuthPolicy = {
  otpTtlMs: number;
  maxAttempts: number;
  maxSends: number;
  resendIntervalMs: number;
  sendWindowMs: number;
  accessTtlSeconds: number;
  refreshTtlSeconds: number;
  mfaTtlSeconds: number;
  /** Development only. Phones that always accept devLogin.code. */
  devLogin?: { phones: ReadonlySet<string>; code: string };
};

export type AuthSecrets = {
  accessKey: Uint8Array;
  otpPepper: string;
  refreshPepper: string;
  encryptionKey: Buffer;
};

export type ClientKind = "web" | "mobile";

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  refreshExpiresIn: number;
};
