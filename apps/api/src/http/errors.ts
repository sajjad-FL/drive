import type { NextFunction, Request, Response } from "express";
import type { Env } from "../config/env.js";

export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

export function errorHandler(env: Env) {
  return function handleError(
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    if (res.headersSent) {
      next(err);
      return;
    }

    const statusCode = statusOf(err);
    const message = clientMessage(err, statusCode, env.NODE_ENV);

    req.log.error({ err, statusCode }, "request failed");
    res.status(statusCode).json({ error: message });
  };
}

function statusOf(err: unknown): number {
  if (err instanceof HttpError) return err.statusCode;
  if (typeof err === "object" && err !== null) {
    const record = err as { status?: unknown; statusCode?: unknown };
    const candidate = record.status ?? record.statusCode;
    if (typeof candidate === "number" && candidate >= 400 && candidate < 600) {
      return candidate;
    }
  }
  return 500;
}

function clientMessage(
  err: unknown,
  statusCode: number,
  nodeEnv: Env["NODE_ENV"],
): string {
  if (statusCode >= 500 && nodeEnv === "production") return "Internal server error";
  if (err instanceof SyntaxError && statusCode === 400) return "Invalid JSON";
  if (err instanceof Error && err.message.trim() !== "") return err.message;
  return statusCode >= 500 ? "Internal server error" : "Request failed";
}
