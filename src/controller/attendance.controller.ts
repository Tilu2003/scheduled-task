import { Job } from "bullmq";
import logger from "../logger";

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THIS FILE DOES:
//
//  Business logic for the "attendance" task type.
//  The worker calls runAttendance() when it picks up a job with taskType = "attendance".
//
//  payload shape: { date: string }
//
//  This is intentionally separate from the worker — the worker only handles
//  queue mechanics. This file handles what actually happens for attendance.
//  In a real HRIS: aggregate punch-in/out records, calculate first-in
//  last-out per employee, save the daily summary report.
// ─────────────────────────────────────────────────────────────────────────────

const SIMULATED_DURATION = Number(process.env.JOB_SIMULATED_DURATION_MS) || 6000;

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function runAttendance(
  payload: { date: string },
  job: Job
) {
  logger.info(`  [attendance]  date: ${payload.date}`);

  await job.updateProgress(50);
  await delay(SIMULATED_DURATION * 0.6);  // aggregating attendance records

  await job.updateProgress(100);
  await delay(SIMULATED_DURATION * 0.4);  // saving summary

  return {
    taskType: "attendance",
    date:     payload.date,
    result:   `Attendance summary generated for ${payload.date}`,
  };
}
