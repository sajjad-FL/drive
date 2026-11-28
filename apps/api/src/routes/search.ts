import { Router } from "express";
import { z } from "zod";
import { vehicleTypeSchema } from "@drivekhom/shared";
import type { Env } from "../config/env.js";
import { resolveOrigin, type SearchOrigin } from "../domain/availability.js";
import { partnerDetail, searchVehicles, vehicleDetail } from "../domain/search.js";
import { HttpError } from "../http/errors.js";

export type SearchHandlers = {
  search(input: {
    pickupAt: Date;
    returnAt: Date;
    origin: SearchOrigin;
    type?: string;
    minPricePerDayPaise?: number;
    maxPricePerDayPaise?: number;
    partnerId?: string;
    sort: "nearest" | "price" | "rating";
  }): Promise<unknown>;
  vehicle(id: string): Promise<unknown>;
  partner(id: string): Promise<unknown>;
};

const searchSchema = z
  .object({
    pickupAt: z.iso.datetime(),
    returnAt: z.iso.datetime(),
    type: vehicleTypeSchema.optional(),
    latitude: z.number().gte(-90).lte(90).optional(),
    longitude: z.number().gte(-180).lte(180).optional(),
    locality: z.string().trim().min(1).max(80).optional(),
    minPricePerDayPaise: z.number().int().nonnegative().optional(),
    maxPricePerDayPaise: z.number().int().nonnegative().optional(),
    partnerId: z
      .string()
      .regex(/^[a-fA-F0-9]{24}$/, "Invalid partner")
      .optional(),
    sort: z.enum(["nearest", "price", "rating"]).default("nearest"),
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.returnAt) <= Date.parse(value.pickupAt)) {
      ctx.addIssue({ code: "custom", message: "Return must be after pickup" });
    }
    const hasLat = value.latitude != null;
    const hasLng = value.longitude != null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        message: "Latitude and longitude are both required",
      });
    }
    if (!hasLat && !value.locality) {
      ctx.addIssue({
        code: "custom",
        message: "Choose a location or a known locality",
      });
    }
    if (
      value.minPricePerDayPaise != null &&
      value.maxPricePerDayPaise != null &&
      value.minPricePerDayPaise > value.maxPricePerDayPaise
    ) {
      ctx.addIssue({ code: "custom", message: "Minimum price is above the maximum" });
    }
  });

export function searchRouter(env: Env, handlers?: SearchHandlers): Router {
  const router = Router();

  router.get("/search", async (req, res) => {
    const query = parse(
      searchSchema,
      normalizeSearch(req.query as Record<string, unknown>),
    );
    const origin = resolveOrigin(query);
    const pickupAt = new Date(query.pickupAt);
    const returnAt = new Date(query.returnAt);
    if (handlers) {
      res.json(
        await handlers.search({
          pickupAt,
          returnAt,
          origin,
          type: query.type,
          minPricePerDayPaise: query.minPricePerDayPaise,
          maxPricePerDayPaise: query.maxPricePerDayPaise,
          partnerId: query.partnerId,
          sort: query.sort,
        }),
      );
      return;
    }
    res.json(
      await searchVehicles(env, {
        pickupAt,
        returnAt,
        origin,
        type: query.type,
        minPricePerDayPaise: query.minPricePerDayPaise,
        maxPricePerDayPaise: query.maxPricePerDayPaise,
        partnerId: query.partnerId,
        sort: query.sort,
      }),
    );
  });

  router.get("/vehicles/:id", async (req, res) => {
    const id = param(req.params.id);
    res.json(handlers ? await handlers.vehicle(id) : await vehicleDetail(id, env));
  });

  router.get("/partners/:id", async (req, res) => {
    const id = param(req.params.id);
    res.json(handlers ? await handlers.partner(id) : await partnerDetail(id, env));
  });

  return router;
}

function normalizeSearch(query: Record<string, unknown>) {
  const text = (key: string) => {
    const value = query[key];
    const raw = Array.isArray(value) ? value[0] : value;
    if (typeof raw !== "string") return undefined;
    const trimmed = raw.trim();
    return trimmed === "" ? undefined : trimmed;
  };
  const num = (key: string) => {
    const value = text(key);
    return value == null ? undefined : Number(value);
  };
  return {
    pickupAt: text("pickupAt"),
    returnAt: text("returnAt"),
    type: text("type"),
    latitude: num("latitude"),
    longitude: num("longitude"),
    locality: text("locality"),
    minPricePerDayPaise: num("minPricePerDayPaise"),
    maxPricePerDayPaise: num("maxPricePerDayPaise"),
    partnerId: text("partnerId"),
    sort: text("sort"),
  };
}

function param(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request");
  }
  return parsed.data;
}
