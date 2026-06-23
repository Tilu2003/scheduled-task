import { Express } from "express";
import { validateRequest } from "../middleware";
import {
  scheduleTaskHandler,
  getAllScheduledTasksHandler,
  getScheduledTaskStatusHandler,
  demoResetHandler,
  demoBurstHandler,
} from "../controller/scheduledTask.controller";
import {
  scheduleTaskSchema,
  getJobStatusSchema,
  demoBurstSchema,
} from "../schema/scheduledTask.schema";
import dotenv from "dotenv";
dotenv.config();

// ─────────────────────────────────────────────────────────────────────────────
//  ROUTES
//
//  Request hits route → validateRequest(schema) checks body shape
//  → if invalid: 400 returned, handler never called
//  → if valid:   handler called with clean req.body
// ─────────────────────────────────────────────────────────────────────────────

export default function (app: Express) {

  // Schedule ANY task (payroll or attendance), now or in the future
  // Body: { taskType, payload, runAt? }
  app.post(
    `/${process.env.ROUT_PREFIX}/scheduled-tasks`,
    validateRequest(scheduleTaskSchema),
    scheduleTaskHandler
  );

  // List all tasks + summary counts
  app.get(
    `/${process.env.ROUT_PREFIX}/scheduled-tasks`,
    getAllScheduledTasksHandler
  );

  // Live status of one job (from Redis, falls back to MongoDB)
  app.get(
    `/${process.env.ROUT_PREFIX}/scheduled-tasks/:jobId/status`,
    validateRequest(getJobStatusSchema),
    getScheduledTaskStatusHandler
  );

  // Reset — clears Redis queue + MongoDB records (demo use only)
  app.delete(
    `/${process.env.ROUT_PREFIX}/scheduled-tasks/demo/reset`,
    demoResetHandler
  );

  // Burst — queue N jobs at once (concurrency demo)
  app.post(
    `/${process.env.ROUT_PREFIX}/scheduled-tasks/demo/burst`,
    validateRequest(demoBurstSchema),
    demoBurstHandler
  );
}
