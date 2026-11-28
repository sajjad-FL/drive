import { SignJWT, jwtVerify } from "jose";
import { HttpError } from "../http/errors.js";

const ISSUER = "drivekhom";
const ACCESS_AUDIENCE = "drivekhom-access";
const MFA_AUDIENCE = "drivekhom-mfa";

export async function signAccess(input: {
  userId: string;
  phone: string;
  role: string;
  key: Uint8Array;
  now: Date;
  ttlSeconds: number;
}): Promise<string> {
  return new SignJWT({ phone: input.phone, role: input.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(ACCESS_AUDIENCE)
    .setSubject(input.userId)
    .setIssuedAt(input.now)
    .setExpirationTime(new Date(input.now.getTime() + input.ttlSeconds * 1000))
    .sign(input.key);
}

export async function readAccess(
  token: string,
  key: Uint8Array,
  now: Date,
): Promise<{ userId: string }> {
  const payload = await verify(token, key, now, ACCESS_AUDIENCE, "Sign in required");
  return { userId: payload.sub };
}

export async function signMfa(input: {
  userId: string;
  phone: string;
  jti: string;
  key: Uint8Array;
  now: Date;
  ttlSeconds: number;
}): Promise<string> {
  return new SignJWT({ phone: input.phone, purpose: "admin-mfa" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(MFA_AUDIENCE)
    .setSubject(input.userId)
    .setJti(input.jti)
    .setIssuedAt(input.now)
    .setExpirationTime(new Date(input.now.getTime() + input.ttlSeconds * 1000))
    .sign(input.key);
}

export async function readMfa(
  token: string,
  key: Uint8Array,
  now: Date,
): Promise<{ userId: string; phone: string; jti: string }> {
  const payload = await verify(token, key, now, MFA_AUDIENCE, "Invalid second factor");
  if (
    payload.purpose !== "admin-mfa" ||
    payload.phone.length === 0 ||
    payload.jti.length === 0
  ) {
    throw new HttpError(401, "Invalid second factor");
  }
  return { userId: payload.sub, phone: payload.phone, jti: payload.jti };
}

async function verify(
  token: string,
  key: Uint8Array,
  now: Date,
  audience: string,
  message: string,
): Promise<{ sub: string; phone: string; purpose: string; jti: string }> {
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience,
      currentDate: now,
    });
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      throw new HttpError(401, message);
    }
    return {
      sub: payload.sub,
      phone: typeof payload.phone === "string" ? payload.phone : "",
      purpose: typeof payload.purpose === "string" ? payload.purpose : "",
      jti: typeof payload.jti === "string" ? payload.jti : "",
    };
  } catch (error: unknown) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, message);
  }
}
