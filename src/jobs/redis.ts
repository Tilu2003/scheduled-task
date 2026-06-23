import { ConnectionOptions } from "bullmq";
import dotenv from "dotenv";
dotenv.config();

// Single shared Redis connection config — imported by queues.ts (producer
// side) and every file in jobs/workers/ (consumer side).
export const redisConnection: ConnectionOptions = {
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
};
