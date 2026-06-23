import { Job } from "bullmq";
import logger from "../logger";

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THIS FILE DOES:
//
//  Business logic for the "payroll" task type.
//  The worker calls runPayroll() when it picks up a job with taskType = "payroll".
//
//  payload shape: { employees: string, month: string }
//
//  This is intentionally separate from the worker — the worker only handles
//  queue mechanics. This file handles what actually happens for payroll.
//  In a real HRIS: hit the payroll API, calculate payslips, send emails, etc.
// ─────────────────────────────────────────────────────────────────────────────

const SIMULATED_DURATION = Number(process.env.JOB_SIMULATED_DURATION_MS) || 6000;

function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function runPayroll(
  payload: { employees: string; month: string },
  job: Job
) {
  logger.info(`  [payroll]  employees: ${payload.employees}`);
  logger.info(`  [payroll]  month:     ${payload.month}`);

  await job.updateProgress(25);
  await delay(SIMULATED_DURATION * 0.4);  // fetching employee records

  await job.updateProgress(60);
  await delay(SIMULATED_DURATION * 0.4);  // calculating payslips

  await job.updateProgress(90);
  await delay(SIMULATED_DURATION * 0.2);  // saving results

  await job.updateProgress(100);

  return {
    taskType:  "payroll",
    employees: payload.employees,
    month:     payload.month,
    result:    `Payroll processed for ${payload.employees} — ${payload.month}`,
  };
}
