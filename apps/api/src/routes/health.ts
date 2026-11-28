import { Router } from "express";
import mongoose from "mongoose";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "drivekhom-api",
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});
