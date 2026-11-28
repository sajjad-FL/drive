import { Schema, model, type InferSchemaType } from "mongoose";

const JOB_STATUSES = ["pending", "running", "done", "failed"] as const;

const jobSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    bookingId: { type: String, required: true, trim: true },
    runAt: { type: Date, required: true },
    status: { type: String, required: true, enum: JOB_STATUSES },
    lockedAt: { type: Date },
    attempts: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true, collection: "jobs" },
);

jobSchema.index({ status: 1, runAt: 1 });

export type Job = InferSchemaType<typeof jobSchema>;
export const Job = model("Job", jobSchema);
