import type { Request, RequestHandler, Response } from "express";
import { HttpError } from "./errors.js";
import type { Actor, AuthService } from "../auth/service.js";

export type { Actor };

export function createGuards(auth: AuthService) {
  const requireAuth: RequestHandler = (req, res, next) => {
    const header = req.header("authorization") ?? "";
    const match = /^Bearer (.+)$/.exec(header);
    if (!match?.[1]) {
      next(new HttpError(401, "Sign in required"));
      return;
    }
    const token = match[1];
    void auth
      .authenticate(token)
      .then((actor) => {
        res.locals.actor = actor;
        next();
      })
      .catch(next);
  };

  function requireRole(...roles: Actor["role"][]): RequestHandler {
    return (_req, res, next) => {
      const actor = readActor(res);
      if (!actor) {
        next(new HttpError(401, "Sign in required"));
        return;
      }
      if (!roles.includes(actor.role)) {
        next(new HttpError(403, "Forbidden"));
        return;
      }
      next();
    };
  }

  /**
   * The signed-in user must own the record. Admin is not an owner.
   * Admin-only actions use requireRole("admin") on their own route.
   */
  function requireOwnership(ownerId: (req: Request) => string): RequestHandler {
    return (req, res, next) => {
      const actor = readActor(res);
      if (!actor) {
        next(new HttpError(401, "Sign in required"));
        return;
      }
      if (actor.userId !== ownerId(req)) {
        next(new HttpError(403, "Forbidden"));
        return;
      }
      next();
    };
  }

  return { requireAuth, requireRole, requireOwnership };
}

function readActor(res: Response): Actor | undefined {
  const actor = res.locals.actor as Actor | undefined;
  if (!actor || typeof actor.userId !== "string") return undefined;
  return actor;
}
