import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

const SCRYPT_KEY_BYTES = 32;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export type OtpDigest = {
  hash: string;
  salt: string;
};

export type SealedSecret = {
  iv: string;
  tag: string;
  ciphertext: string;
};

export async function hashOtp(code: string, pepper: string): Promise<OtpDigest> {
  const salt = randomBytes(16);
  const hash = await scryptKey(`${pepper}:${code}`, salt);
  return { hash: hash.toString("base64"), salt: salt.toString("base64") };
}

export async function otpMatches(
  code: string,
  salt: string,
  expectedHash: string,
  pepper: string,
): Promise<boolean> {
  try {
    const actual = await scryptKey(`${pepper}:${code}`, Buffer.from(salt, "base64"));
    const expected = Buffer.from(expectedHash, "base64");
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Passwords use the same salted, peppered scrypt as codes, under their own prefix. */
export function hashPassword(password: string, pepper: string): Promise<OtpDigest> {
  return hashOtp(`pw:${password}`, pepper);
}

export function passwordMatches(
  password: string,
  digest: OtpDigest,
  pepper: string,
): Promise<boolean> {
  return otpMatches(`pw:${password}`, digest.salt, digest.hash, pepper);
}

export function hashRefreshToken(token: string, pepper: string): string {
  return createHash("sha256").update(`${pepper}:${token}`).digest("hex");
}

export function encryptSecret(plain: Buffer, key: Buffer): SealedSecret {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return {
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptSecret(sealed: SealedSecret, key: Buffer): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(sealed.ciphertext, "base64")),
    decipher.final(),
  ]);
}

export function currentTotp(secret: Buffer, now: Date): string {
  const step = Math.floor(now.getTime() / 30_000);
  return hotp(secret, step);
}

export function totpMatches(secret: Buffer, code: string, now: Date): boolean {
  const step = Math.floor(now.getTime() / 30_000);
  const candidate = Buffer.from(code);
  for (let delta = -1; delta <= 1; delta += 1) {
    const expected = Buffer.from(hotp(secret, step + delta));
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      return true;
    }
  }
  return false;
}

export function otpauthUri(account: string, secret: Buffer): string {
  const label = encodeURIComponent(`Dwijo:${account}`);
  const params = new URLSearchParams({
    secret: base32Encode(secret),
    issuer: "Dwijo",
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function scryptKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, SCRYPT_KEY_BYTES, { N: 16384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

function hotp(secret: Buffer, counter: number): string {
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(counterBytes).digest();
  const last = digest[digest.length - 1];
  if (last === undefined) throw new Error("Empty authenticator digest");
  const offset = last & 0x0f;
  const b0 = digest[offset];
  const b1 = digest[offset + 1];
  const b2 = digest[offset + 2];
  const b3 = digest[offset + 3];
  if (b0 === undefined || b1 === undefined || b2 === undefined || b3 === undefined) {
    throw new Error("Short authenticator digest");
  }
  const binary = ((b0 & 0x7f) << 24) | (b1 << 16) | (b2 << 8) | b3;
  return String(binary % 1_000_000).padStart(6, "0");
}

function base32Encode(data: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of data) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      const index = (value >>> (bits - 5)) & 31;
      output += BASE32[index] ?? "";
      bits -= 5;
    }
  }
  if (bits > 0) {
    const index = (value << (5 - bits)) & 31;
    output += BASE32[index] ?? "";
  }
  return output;
}
