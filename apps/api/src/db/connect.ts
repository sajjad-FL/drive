import mongoose from "mongoose";
import type { Logger } from "pino";

/** Opens the Atlas (or local) replica-set connection. Transactions need a replica set. */
export async function connectDb(uri: string, logger: Logger): Promise<typeof mongoose> {
  mongoose.connection.on("error", (error: unknown) => {
    logger.error({ err: error }, "MongoDB connection error");
  });
  await mongoose.connect(uri);
  return mongoose;
}
