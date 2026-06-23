import { Worker, Job } from "bullmq";
import { redisConnection } from "../redis";
import { findAndUpdateScheduledTask } from "../../service/scheduledTask.service";
import logger from "../../logger";
import dotenv from "dotenv";
dotenv.config();

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THIS FILE DOES:
//
//  This is the worker — pure queue mechanics only.
//  It watches Redis 24/7. When a job becomes available (immediately or after
//  its delay expires), it picks it up, updates MongoDB status, and dispatches
//  to the right controller based on taskType.
//
//  ADDING A NEW TASK TYPE:
//    1. Create src/controller/yourTask.controller.ts
//    2. Export a run function from it
//    3. Import it here and add one line to taskHandlers
//    This file's worker logic never needs to change.
// ─────────────────────────────────────────────────────────────────────────────

import { runPayroll }    from "../../controller/payroll.controller";
import { runAttendance } from "../../controller/attendance.controller";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY) || 5;
const SIMULATED_DURATION = Number(process.env.JOB_SIMULATED_DURATION_MS) || 6000;

// ── Task registry ─────────────────────────────────────────────────────────────
// Maps taskType → controller function.
// To add a new task type: import its controller and add one line here.
const taskHandlers: Record<string, (payload: any, job: Job) => Promise<any>> = {
  payroll:    runPayroll,
  attendance: runAttendance,
};

// ── Worker instance ───────────────────────────────────────────────────────────
export const taskWorker = new Worker(
  "scheduled-tasks",

  async (job: Job) => {
    const { taskType, payload, scheduledTaskId } = job.data;

    logger.info(`▶ STARTED   [${taskType}]  job: ${job.id}`);

    // Mark as active in MongoDB
    await findAndUpdateScheduledTask(
      { _id: scheduledTaskId },
      { status: "active", startedAt: new Date() }
    );

    // Dispatch to the right controller
    const handler = taskHandlers[taskType];
    if (!handler) {
      throw new Error(
        `Unknown taskType: "${taskType}". Registered types: ${Object.keys(taskHandlers).join(", ")}`
      );
    }

    const result = await handler(payload, job);

    // Mark as completed in MongoDB
    await findAndUpdateScheduledTask(
      { _id: scheduledTaskId },
      { status: "completed", completedAt: new Date() }
    );

    logger.info(`✔ FINISHED  [${taskType}]  job: ${job.id}`);

    return result;
  },

  {
    connection:  redisConnection,
    concurrency: CONCURRENCY,
  }
);

// ── Worker event listeners ────────────────────────────────────────────────────
taskWorker.on("failed", async (job, err) => {
  logger.error(`✘ FAILED    [${job?.data?.taskType}]  job: ${job?.id}  error: ${err.message}`);
  if (job?.data?.scheduledTaskId) {
    await findAndUpdateScheduledTask(
      { _id: job.data.scheduledTaskId },
      { status: "failed", error: err.message }
    );
  }
});

logger.info(`════════════════════════════════════════════════════`);
logger.info(`[TaskWorker] READY — concurrency: ${CONCURRENCY} slots`);
logger.info(`[TaskWorker] each job artificially takes ${SIMULATED_DURATION}ms`);
logger.info(`[TaskWorker] watching queue: scheduled-tasks`);
logger.info(`[TaskWorker] handles: ${Object.keys(taskHandlers).join(" | ")}`);
logger.info(`════════════════════════════════════════════════════`);
