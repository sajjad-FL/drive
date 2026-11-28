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
