import { FilterQuery, UpdateQuery } from "mongoose";
import ScheduledTask, { ScheduledTaskDocument } from "../model/scheduledTask.model";

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THIS FILE DOES:
//
//  All MongoDB operations for ScheduledTask in one place.
//  Controller and Worker both import from here — never touch the model directly.
// ─────────────────────────────────────────────────────────────────────────────

// Called by Controller when API receives request — creates the permanent record
export async function createScheduledTask(input: Partial<ScheduledTaskDocument>) {
  try {
    return await ScheduledTask.create(input);
  } catch (error: any) {
    throw new Error(error);
  }
}

// Called by Worker when it picks up a job — updates status, startedAt, completedAt
export async function findAndUpdateScheduledTask(
  query: FilterQuery<ScheduledTaskDocument>,
  update: UpdateQuery<ScheduledTaskDocument>
) {
  return ScheduledTask.findOneAndUpdate(query, update, { new: true }).lean();
}

// Called by status endpoint — returns single job's record
export async function findScheduledTask(query: FilterQuery<ScheduledTaskDocument>) {
  return ScheduledTask.findOne(query).lean();
}

// Called by list endpoint — returns all records sorted newest first
export async function findScheduledTasks(query: FilterQuery<ScheduledTaskDocument> = {}) {
  return ScheduledTask.find(query).sort({ createdAt: -1 }).lean();
}
