import { z } from "zod";
import { roleSchema } from "./roles.js";

export const phoneSchema = z
  .string()
  .regex(/^\+[1-9]\d{7,14}$/, "Enter a phone number in international format");

export const otpCodeSchema = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

export const authClientSchema = z.enum(["web", "mobile"], {
  error: "Client must be web or mobile",
});

export const otpRequestSchema = z.object({ phone: phoneSchema });

export const PASSWORD_MIN = 8;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters for the password`)
  .max(128, "Use at most 128 characters for the password");

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Enter your full name")
  .max(80, "Use at most 80 characters for the name");

/** Step one of sign-up: the number must be free, then it gets a code by SMS. */
export const signUpStartSchema = z.object({ phone: phoneSchema });

/** Step two: the account is made only once the code from the SMS is right. */
export const signUpSchema = z.object({
  name: fullNameSchema,
  phone: phoneSchema,
  password: passwordSchema,
  code: otpCodeSchema,
  client: authClientSchema,
});

export const passwordSignInSchema = z.object({
  phone: phoneSchema,
  // Old passwords stay valid even if the length rule changes, so only require one here.
  password: z.string().min(1, "Enter your password").max(128),
  client: authClientSchema,
  totp: otpCodeSchema.optional(),
});

export const passwordResetSchema = z.object({
  phone: phoneSchema,
  code: otpCodeSchema,
  password: passwordSchema,
  client: authClientSchema,
});

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: otpCodeSchema,
  client: authClientSchema,
  totp: otpCodeSchema.optional(),
});

export const totpVerifySchema = z.object({
  mfaToken: z.string().min(1, "Second factor token is required"),
  code: otpCodeSchema,
  client: authClientSchema,
});

export const refreshSessionSchema = z
  .object({
    client: authClientSchema,
    refreshToken: z.string().min(20).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.client === "mobile" && !value.refreshToken) {
      ctx.addIssue({
        code: "custom",
        path: ["refreshToken"],
        message: "Refresh token is required",
      });
    }
  });

export const sessionUserSchema = z.object({
  id: z.string(),
  phone: phoneSchema,
  name: z.string(),
  role: roleSchema,
});

export const mobileSessionResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(20),
  accessExpiresIn: z.number(),
  refreshExpiresIn: z.number(),
  user: sessionUserSchema,
});

export const mfaChallengeSchema = z.object({
  secondFactorRequired: z.literal(true),
  mfaToken: z.string().min(1),
});

export type AuthClient = z.infer<typeof authClientSchema>;
export type SessionUser = z.infer<typeof sessionUserSchema>;
export type MobileSession = z.infer<typeof mobileSessionResponseSchema>;
