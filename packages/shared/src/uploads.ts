import { z } from "zod";

export const photoKeySchema = z
  .string()
  .regex(/^photos\/[^/]+\/[^/]+\.jpg$/, "Invalid photo")
  .refine((value) => !value.includes(".."), "Invalid photo");
