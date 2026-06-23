import { Queue } from "bullmq";
import { redisConnection } from "./redis";

// One Queue instance = the "mailbox" jobs go into. Controllers import this
// to ADD jobs. The worker (jobs/workers/task.worker.ts) is the separate
// process that PROCESSES jobs from this queue. No processing logic lives
// in this file — it only defines where jobs wait.
export const taskQueue = new Queue("scheduled-tasks", {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: "exponential", delay: 3000 },
    removeOnComplete: 200,
    removeOnFail: 200,
  },
});
