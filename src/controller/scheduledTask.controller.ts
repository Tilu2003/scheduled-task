import { Request, Response } from "express";
import { v4 as uuid } from "uuid";
import { taskQueue } from "../jobs/queues";
import {
  createScheduledTask,
  findScheduledTask,
  findScheduledTasks,
} from "../service/scheduledTask.service";
import logger from "../logger";

// ─────────────────────────────────────────────────────────────────────────────
//  Helper: convert user's local date + time → UTC Date
//
//  User sends:  scheduleDate: "2026-06-22"
//               scheduleTime: "16:46"
//               timezone:     "Asia/Colombo"
//
//  How it works:
//  1. Build "2026-06-22T16:46:00Z" — treat it as UTC temporarily
//  2. Ask Intl: "what time does that UTC show in Asia/Colombo?" → e.g. 22:16
//  3. Calculate diff: user wants 16:46, Intl shows 22:16 → diff = -330 min
//  4. Shift the date by that diff → gives correct UTC for 16:46 Colombo time
// ─────────────────────────────────────────────────────────────────────────────
function buildScheduledAt(
  scheduleDate?: string,
  scheduleTime?: string,
  timezone: string = "Asia/Colombo"
): Date | null {
  if (!scheduleDate && !scheduleTime) return null;

  const date = scheduleDate || new Date().toLocaleDateString("en-CA");
  const time = scheduleTime || "00:00";

  // Step 1: treat the user's local time as UTC temporarily
  const tempDate = new Date(`${date}T${time}:00Z`);

  // Step 2: ask Intl what that UTC looks like in the target timezone
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hour:   "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts   = fmt.formatToParts(tempDate);
  const fmtHour = Number(parts.find(p => p.type === "hour")?.value   ?? 0);
  const fmtMin  = Number(parts.find(p => p.type === "minute")?.value ?? 0);

  // Step 3: what the user actually wants
  const [wantHour, wantMin] = time.split(":").map(Number);

  // Step 4: calculate the difference and shift
  let diffMin = (wantHour * 60 + wantMin) - (fmtHour * 60 + fmtMin);
  if (diffMin > 720)  diffMin -= 1440;
  if (diffMin < -720) diffMin += 1440;

  return new Date(tempDate.getTime() + diffMin * 60 * 1000);
}


// ── POST /api/scheduled-tasks ─────────────────────────────────────────────────
export async function scheduleTaskHandler(req: Request, res: Response) {
  try {
    const { taskType, payload, scheduleDate, scheduleTime, timezone } = req.body;

    const scheduledAt = buildScheduledAt(scheduleDate, scheduleTime, timezone);

    const now     = new Date();
    const runAt   = scheduledAt ?? now;
    const delayMs = Math.max(0, runAt.getTime() - now.getTime());
    const isDelayed = delayMs > 0;

    const jobId = `${taskType}-${uuid()}`;

    const savedTask = await createScheduledTask({
      jobId,
      taskType:    taskType as "payroll" | "attendance",
      payload,
      status:      isDelayed ? "delayed" : "queued",
      scheduledAt: runAt,
    });

    await taskQueue.add(
      taskType,
      {
        taskType,
        payload,
        scheduledTaskId: savedTask._id.toString(),
      },
      {
        jobId,
        delay: delayMs,
      }
    );

    const displayTimezone = timezone || "Asia/Colombo";
    const localTimeStr = runAt.toLocaleString("en-GB", {
      timeZone:  displayTimezone,
      dateStyle: "medium",
      timeStyle: "short",
    });

    logger.info(`→ SCHEDULED  [${taskType}]  at: ${localTimeStr} (${displayTimezone})  delay: ${delayMs}ms`);

    return res.status(202).send({
      jobId,
      taskType,
      scheduledTaskId:  savedTask._id,
      status:           isDelayed ? "delayed" : "queued",
      scheduledAt:      runAt.toISOString(),
      scheduledAtLocal: localTimeStr,
      timezone:         displayTimezone,
      delayMs,
      message: isDelayed
        ? `Task scheduled for ${localTimeStr} — will run automatically at that time`
        : "Task queued — worker is picking it up now",
    });

  } catch (err: any) {
    logger.error(`Couldn't schedule task: ${err}`);
    return res.status(500).send({ error: err.message });
  }
}


// ── GET /api/scheduled-tasks ──────────────────────────────────────────────────
export async function getAllScheduledTasksHandler(req: Request, res: Response) {
  try {
    const tasks = await findScheduledTasks();

    const summary = {
      total:     tasks.length,
      delayed:   tasks.filter(t => t.status === "delayed").length,
      queued:    tasks.filter(t => t.status === "queued").length,
      active:    tasks.filter(t => t.status === "active").length,
      completed: tasks.filter(t => t.status === "completed").length,
      failed:    tasks.filter(t => t.status === "failed").length,
    };

    return res.send({ summary, tasks });
  } catch (err: any) {
    logger.error(`Couldn't list tasks: ${err}`);
    return res.status(500).send({ error: err.message });
  }
}


// ── GET /api/scheduled-tasks/:jobId/status ────────────────────────────────────
export async function getScheduledTaskStatusHandler(req: Request, res: Response) {
  try {
    const { jobId } = req.params;

    const bullJob = await taskQueue.getJob(jobId);

    if (bullJob) {
      const state       = await bullJob.getState();
      const remainingMs = state === "delayed"
        ? Math.max(0, (bullJob.timestamp + bullJob.delay) - Date.now())
        : 0;

      return res.send({
        jobId,
        status:   state,
        progress: bullJob.progress,
        firesAt:  state === "delayed"
          ? new Date(Date.now() + remainingMs).toLocaleString("en-GB", {
              timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short",
            })
          : null,
        remainingSeconds: state === "delayed" ? Math.round(remainingMs / 1000) : null,
        result:   state === "completed" ? bullJob.returnvalue : null,
        error:    state === "failed"    ? bullJob.failedReason : null,
        source:   "redis-live",
      });
    }

    const record = await findScheduledTask({ jobId });
    if (!record) return res.sendStatus(404);
    return res.send({ ...record, source: "mongodb" });

  } catch (err: any) {
    logger.error(`Couldn't get status for ${req.params.jobId}: ${err}`);
    return res.status(500).send({ error: err.message });
  }
}


// ── DELETE /api/scheduled-tasks/demo/reset ────────────────────────────────────
export async function demoResetHandler(req: Request, res: Response) {
  try {
    await taskQueue.drain();
    await taskQueue.clean(0, 1000, "completed");
    await taskQueue.clean(0, 1000, "failed");
    await taskQueue.clean(0, 1000, "delayed");

    const ScheduledTask = (await import("../model/scheduledTask.model")).default;
    await ScheduledTask.deleteMany({});

    logger.info("→ RESET: queue drained and all records cleared");
    return res.send({ message: "Reset complete" });
  } catch (err: any) {
    return res.status(500).send({ error: err.message });
  }
}


// ── POST /api/scheduled-tasks/demo/burst ──────────────────────────────────────
export async function demoBurstHandler(req: Request, res: Response) {
  try {
    const count = Math.min(Number(req.body.count) || 5, 500);
    const jobIds: string[] = [];

    for (let i = 1; i <= count; i++) {
      const jobId = `burst-task-${i}-${uuid()}`;
      const savedTask = await createScheduledTask({
        jobId,
        taskType:    "payroll",
        payload:     { employees: `emp-${i}`, month: "June 2026" },
        status:      "queued",
        scheduledAt: new Date(),
      });

      await taskQueue.add(
        "payroll",
        {
          taskType: "payroll",
          payload: { employees: `emp-${i}`, month: "June 2026" },
          scheduledTaskId: savedTask._id.toString(),
        },
        { jobId }
      );
      jobIds.push(jobId);
    }

    logger.info(`══ BURST: queued ${count} tasks simultaneously ══`);
    return res.status(202).send({
      message: `${count} jobs queued at the same instant — watch the worker terminal`,
      jobIds,
    });
  } catch (err: any) {
    return res.status(500).send({ error: err.message });
  }
}