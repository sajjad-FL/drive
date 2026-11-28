import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryAuth } from "../src/auth/service.js";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { HttpError, errorHandler } from "../src/http/errors.js";
import { testEnv } from "./env-fixture.js";
import { testCatalog } from "./stack.js";

const env = loadEnv({
  ...testEnv,
  RATE_LIMIT_MAX: "1000",
});
const stack = testCatalog(env);

describe("HTTP app", () => {
  const app = createApp(env, createMemoryAuth(env), stack.catalog, stack.uploads);

  beforeEach(() => {
    process.env.NODE_ENV = "test";
  });

  it("answers the health check without a database", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "drivekhom-api",
      db: "disconnected",
    });
    expect(response.headers["x-request-id"]).toBeTruthy();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("allows the configured web origin", async () => {
    const response = await request(app)
      .get("/health")
      .set("Origin", "http://localhost:3000");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
  });

  it("returns JSON for unknown routes", async () => {
    const response = await request(app).get("/missing");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: "Not found" });
  });

  it("turns invalid JSON into a 400", async () => {
    const response = await request(app)
      .post("/health")
      .set("Content-Type", "application/json")
      .send("{");
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: "Invalid JSON" });
  });
});

describe("error handler", () => {
  function run(err: unknown, nodeEnv: "test" | "production" = "test") {
    const handler = errorHandler({ ...env, NODE_ENV: nodeEnv });
    const req = { log: { error: () => undefined } } as unknown as express.Request;
    let statusCode = 0;
    let body: unknown;
    const res = {
      headersSent: false,
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        body = payload;
        return this;
      },
    } as unknown as express.Response;
    handler(err, req, res, () => undefined);
    return { statusCode, body };
  }

  it("returns the HttpError message and status", () => {
    const result = run(new HttpError(403, "Forbidden"));
    expect(result).toEqual({ statusCode: 403, body: { error: "Forbidden" } });
  });

  it("hides internal errors in production", () => {
    const result = run(new Error("mongo password leaked"), "production");
    expect(result).toEqual({ statusCode: 500, body: { error: "Internal server error" } });
  });
});
