import { randomBytes, randomInt, randomUUID } from "node:crypto";
import type { Env } from "../config/env.js";
import { HttpError } from "../http/errors.js";
import {
  decryptSecret,
  hashOtp,
  hashPassword,
  hashRefreshToken,
  otpMatches,
  passwordMatches,
  totpMatches,
} from "./crypto.js";
import { MemoryAuthStores } from "./memory.js";
import type { SmsSender } from "./sms.js";
import { authPolicy, secretsFromEnv } from "./secrets.js";
import { readAccess, readMfa, signAccess, signMfa } from "./tokens.js";
import type {
  Account,
  AuthPolicy,
  AuthSecrets,
  AuthStores,
  OtpRecord,
  SessionTokens,
} from "./types.js";

export type Actor = {
  userId: string;
  role: Account["role"];
  phone: string;
};

export type VerifyResult =
  | { kind: "session"; tokens: SessionTokens; account: Account }
  | { kind: "mfa"; mfaToken: string };

const INVALID_CODE = "Invalid code";
const TOO_MANY_ATTEMPTS = "Too many attempts";
const INVALID_FACTOR = "Invalid second factor";
const WRONG_PASSWORD = "Wrong phone number or password";
const PHONE_TAKEN = "This phone number already has an account. Sign in instead.";

export class AuthService {
  constructor(
    private readonly stores: AuthStores,
    private readonly sms: SmsSender,
    private readonly policy: AuthPolicy,
    private readonly secrets: AuthSecrets,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async requestOtp(phone: string): Promise<{ expiresIn: number; code: string }> {
    const now = this.now();
    const since = new Date(now.getTime() - this.policy.sendWindowMs);
    const sent = await this.stores.otp.countSince(phone, since);
    if (sent >= this.policy.maxSends) {
      throw new HttpError(429, "Too many codes sent. Try again later.");
    }
    const latest = await this.stores.otp.latest(phone);
    if (
      latest &&
      now.getTime() - latest.createdAt.getTime() < this.policy.resendIntervalMs
    ) {
      throw new HttpError(429, "Wait before requesting another code");
    }

    const code = this.isDevLogin(phone)
      ? (this.policy.devLogin?.code ?? "")
      : String(randomInt(0, 1_000_000)).padStart(6, "0");
    const digest = await hashOtp(code, this.secrets.otpPepper);
    const record: OtpRecord = {
      id: randomUUID(),
      phone,
      codeHash: digest.hash,
      salt: digest.salt,
      expiresAt: new Date(now.getTime() + this.policy.otpTtlMs),
      attempts: 0,
      totpAttempts: 0,
      consumedAt: null,
      mfaJti: null,
      mfaExpiresAt: null,
      mfaUsedAt: null,
      createdAt: now,
    };
    await this.stores.otp.insert(record);
    const minutes = Math.max(1, Math.round(this.policy.otpTtlMs / 60_000));
    await this.sms.send(
      phone,
      `Your Dwijo code is ${code}. It expires in ${minutes} minutes.`,
    );
    return { expiresIn: Math.ceil(this.policy.otpTtlMs / 1000), code };
  }

  /** Texts a code to a number that has no account yet, to prove the phone is theirs. */
  async startSignUp(phone: string): Promise<{ expiresIn: number; code: string }> {
    if (await this.stores.users.findByPhone(phone)) throw new HttpError(409, PHONE_TAKEN);
    return this.requestOtp(phone);
  }

  /** A new customer account from a name, phone and password, once the SMS code is right. */
  async signUp(
    name: string,
    phone: string,
    password: string,
    code: string,
  ): Promise<VerifyResult> {
    if (await this.stores.users.findByPhone(phone)) throw new HttpError(409, PHONE_TAKEN);
    await this.claimCode(phone, code);
    const secret = await hashPassword(password, this.secrets.otpPepper);
    let account: Account;
    try {
      account = await this.stores.users.createWithPassword(phone, name, secret);
    } catch (error: unknown) {
      if (error instanceof Error && error.message === "duplicate phone") {
        throw new HttpError(409, PHONE_TAKEN);
      }
      throw error;
    }
    return { kind: "session", tokens: await this.issue(account), account };
  }

  /** Phone and password. Admins still need their authenticator code after this. */
  async signIn(phone: string, password: string, totp?: string): Promise<VerifyResult> {
    const now = this.now();
    const account = await this.stores.users.findByPhone(phone);
    const secret = account ? await this.stores.users.passwordOf(account.id) : null;
    if (!account || !secret) {
      // Same work as a real check, so a missing account takes as long as a wrong password.
      await hashPassword(password, this.secrets.otpPepper);
      throw new HttpError(401, WRONG_PASSWORD);
    }
    if (!(await passwordMatches(password, secret, this.secrets.otpPepper))) {
      throw new HttpError(401, WRONG_PASSWORD);
    }
    if (account.status === "suspended") {
      throw new HttpError(403, "This account is suspended");
    }
    if (account.role !== "admin") {
      return { kind: "session", tokens: await this.issue(account), account };
    }
    // The authenticator step is tracked on a challenge record, as after a code.
    const challenge: OtpRecord = {
      id: randomUUID(),
      phone,
      codeHash: "",
      salt: "",
      expiresAt: now,
      attempts: 0,
      totpAttempts: 0,
      consumedAt: now,
      mfaJti: null,
      mfaExpiresAt: null,
      mfaUsedAt: null,
      createdAt: now,
    };
    await this.stores.otp.insert(challenge);
    return this.finishAdmin(account, challenge, totp, now);
  }

  /** Forgot password: the texted code proves the phone, then the new password is set. */
  async resetPassword(
    phone: string,
    code: string,
    password: string,
  ): Promise<VerifyResult> {
    const now = this.now();
    const taken = await this.claimCode(phone, code);
    const account = await this.stores.users.findByPhone(phone);
    if (!account) {
      throw new HttpError(404, "No account uses this phone number. Create one instead.");
    }
    if (account.status === "suspended") {
      throw new HttpError(403, "This account is suspended");
    }
    await this.stores.users.setPassword(
      account.id,
      await hashPassword(password, this.secrets.otpPepper),
    );
    // Sessions opened with the old password end.
    await this.stores.sessions.revokeUser(account.id, now);
    if (account.role !== "admin") {
      return { kind: "session", tokens: await this.issue(account), account };
    }
    return this.finishAdmin(account, taken, undefined, now);
  }

  async verifyOtp(phone: string, code: string, totp?: string): Promise<VerifyResult> {
    const now = this.now();
    const taken = await this.claimCode(phone, code);
    const existing = await this.stores.users.findByPhone(phone);
    if (existing?.status === "suspended") {
      throw new HttpError(403, "This account is suspended");
    }
    const account = existing ?? (await this.stores.users.createCustomer(phone));
    if (account.role !== "admin") {
      return { kind: "session", tokens: await this.issue(account), account };
    }
    return this.finishAdmin(account, taken, totp, now);
  }

  /** Checks a texted code and uses it up. */
  private async claimCode(phone: string, code: string): Promise<OtpRecord> {
    const now = this.now();
    const challenge = await this.stores.otp.latest(phone);
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= now) {
      await hashOtp(code, this.secrets.otpPepper);
      throw new HttpError(401, INVALID_CODE);
    }

    const taken = await this.stores.otp.takeAttempt(
      challenge.id,
      this.policy.maxAttempts,
    );
    if (!taken) throw new HttpError(401, TOO_MANY_ATTEMPTS);
    const matches = await otpMatches(
      code,
      taken.salt,
      taken.codeHash,
      this.secrets.otpPepper,
    );
    if (!matches) {
      if (taken.attempts >= this.policy.maxAttempts) {
        throw new HttpError(401, TOO_MANY_ATTEMPTS);
      }
      throw new HttpError(401, INVALID_CODE);
    }

    const won = await this.stores.otp.consume(challenge.id, now);
    if (!won) throw new HttpError(401, INVALID_CODE);
    return taken;
  }

  async verifyTotp(
    mfaToken: string,
    code: string,
  ): Promise<{ tokens: SessionTokens; account: Account }> {
    const now = this.now();
    const claims = await readMfa(mfaToken, this.secrets.accessKey, now);
    const challenge = await this.stores.otp.findByMfaJti(claims.jti);
    if (
      !challenge ||
      challenge.mfaUsedAt ||
      challenge.phone !== claims.phone ||
      !challenge.mfaExpiresAt ||
      challenge.mfaExpiresAt <= now
    ) {
      throw new HttpError(401, INVALID_FACTOR);
    }
    const taken = await this.stores.otp.takeTotpAttempt(
      challenge.id,
      this.policy.maxAttempts,
    );
    if (!taken) throw new HttpError(401, TOO_MANY_ATTEMPTS);

    const account = await this.requireActiveAdmin(claims.userId);
    const secret = await this.adminSecret(account.id);
    if (!totpMatches(secret, code, now) && !this.devTotp(account.phone, code)) {
      if (taken.totpAttempts >= this.policy.maxAttempts) {
        throw new HttpError(401, TOO_MANY_ATTEMPTS);
      }
      throw new HttpError(401, INVALID_FACTOR);
    }

    const won = await this.stores.otp.consume(challenge.id, now, "mfa");
    if (!won) throw new HttpError(401, INVALID_FACTOR);
    return { tokens: await this.issue(account), account };
  }

  async refresh(
    refreshToken: string,
  ): Promise<{ tokens: SessionTokens; account: Account }> {
    const now = this.now();
    const session = await this.stores.sessions.findByHash(
      hashRefreshToken(refreshToken, this.secrets.refreshPepper),
    );
    if (!session) throw new HttpError(401, "Session expired");
    if (session.revokedAt) {
      await this.stores.sessions.revokeFamily(session.familyId, now);
      throw new HttpError(401, "Session expired");
    }
    if (session.expiresAt <= now) throw new HttpError(401, "Session expired");

    const account = await this.stores.users.findById(session.userId);
    if (!account || account.status !== "active") {
      await this.stores.sessions.revokeFamily(session.familyId, now);
      throw new HttpError(403, "This account is suspended");
    }

    const rotated = await this.stores.sessions.revokeIfActive(session.id, now);
    if (!rotated) {
      await this.stores.sessions.revokeFamily(session.familyId, now);
      throw new HttpError(401, "Session expired");
    }
    return { tokens: await this.issue(account, session.familyId), account };
  }

  async erase(userId: string): Promise<void> {
    const account = await this.stores.users.findById(userId);
    if (!account) throw new HttpError(404, "Account not found");
    if (account.role === "admin") throw new HttpError(403, "Forbidden");
    const phone = await this.unusedPhone();
    const now = this.now();
    await this.stores.sessions.revokeUser(userId, now);
    await this.stores.otp.deletePhone(account.phone);
    await this.stores.users.erase(userId, phone);
  }

  async logout(refreshToken: string): Promise<string | null> {
    const session = await this.stores.sessions.findByHash(
      hashRefreshToken(refreshToken, this.secrets.refreshPepper),
    );
    if (!session) return null;
    await this.stores.sessions.revokeFamily(session.familyId, this.now());
    return session.userId;
  }

  /** The signed-in person's own name and phone. */
  async profile(userId: string): Promise<Pick<Account, "name" | "phone" | "role">> {
    const account = await this.stores.users.findById(userId);
    if (!account) throw new HttpError(404, "Account not found");
    return { name: account.name, phone: account.phone, role: account.role };
  }

  async authenticate(accessToken: string): Promise<Actor> {
    const claims = await readAccess(accessToken, this.secrets.accessKey, this.now());
    const account = await this.stores.users.findById(claims.userId);
    if (!account || account.status !== "active") {
      throw new HttpError(401, "Sign in required");
    }
    return { userId: account.id, role: account.role, phone: account.phone };
  }

  private async finishAdmin(
    account: Account,
    challenge: OtpRecord,
    totp: string | undefined,
    now: Date,
  ): Promise<VerifyResult> {
    const secret = await this.adminSecret(account.id);
    if (totp) {
      const taken = await this.stores.otp.takeTotpAttempt(
        challenge.id,
        this.policy.maxAttempts,
      );
      if (!taken) throw new HttpError(401, TOO_MANY_ATTEMPTS);
      if (totpMatches(secret, totp, now) || this.devTotp(account.phone, totp)) {
        const won = await this.stores.otp.consume(challenge.id, now, "mfa");
        if (!won) throw new HttpError(401, INVALID_FACTOR);
        return { kind: "session", tokens: await this.issue(account), account };
      }
      if (taken.totpAttempts >= this.policy.maxAttempts) {
        throw new HttpError(401, TOO_MANY_ATTEMPTS);
      }
    }

    const jti = randomUUID();
    const current = (await this.stores.otp.latest(account.phone)) ?? challenge;
    current.mfaJti = jti;
    current.mfaExpiresAt = new Date(now.getTime() + this.policy.mfaTtlSeconds * 1000);
    await this.stores.otp.save(current);
    const mfaToken = await signMfa({
      userId: account.id,
      phone: account.phone,
      jti,
      key: this.secrets.accessKey,
      now,
      ttlSeconds: this.policy.mfaTtlSeconds,
    });
    return { kind: "mfa", mfaToken };
  }

  private isDevLogin(phone: string): boolean {
    return this.policy.devLogin?.phones.has(phone) ?? false;
  }

  private devTotp(phone: string, code: string): boolean {
    return this.isDevLogin(phone) && code === this.policy.devLogin?.code;
  }

  private async unusedPhone(): Promise<string> {
    // ponytail: five draws. A collision on a 14-digit suffix is the ceiling.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const phone = `+9${String(randomInt(0, 10 ** 14)).padStart(14, "0")}`;
      if (!(await this.stores.users.findByPhone(phone))) return phone;
    }
    throw new HttpError(500, "Could not delete the account");
  }

  private async requireActiveAdmin(userId: string): Promise<Account> {
    const account = await this.stores.users.findById(userId);
    if (!account || account.role !== "admin" || account.status !== "active") {
      throw new HttpError(401, INVALID_FACTOR);
    }
    return account;
  }

  private async adminSecret(userId: string): Promise<Buffer> {
    const factor = await this.stores.factors.findByUserId(userId);
    if (!factor) throw new HttpError(403, "Admin second factor is not set up");
    try {
      return decryptSecret(factor, this.secrets.encryptionKey);
    } catch {
      throw new HttpError(401, INVALID_FACTOR);
    }
  }

  private async issue(
    account: Account,
    familyId: string = randomUUID(),
  ): Promise<SessionTokens> {
    const now = this.now();
    const refreshToken = randomBytes(32).toString("base64url");
    await this.stores.sessions.insert({
      id: randomUUID(),
      userId: account.id,
      familyId,
      tokenHash: hashRefreshToken(refreshToken, this.secrets.refreshPepper),
      expiresAt: new Date(now.getTime() + this.policy.refreshTtlSeconds * 1000),
      revokedAt: null,
      createdAt: now,
    });
    const accessToken = await signAccess({
      userId: account.id,
      phone: account.phone,
      role: account.role,
      key: this.secrets.accessKey,
      now,
      ttlSeconds: this.policy.accessTtlSeconds,
    });
    return {
      accessToken,
      refreshToken,
      accessExpiresIn: this.policy.accessTtlSeconds,
      refreshExpiresIn: this.policy.refreshTtlSeconds,
    };
  }
}

export function createMemoryAuth(
  env: Env,
  sms: SmsSender = { async send() {} },
  now?: () => Date,
): AuthService {
  return new AuthService(
    new MemoryAuthStores(),
    sms,
    authPolicy(env),
    secretsFromEnv(env),
    now,
  );
}
