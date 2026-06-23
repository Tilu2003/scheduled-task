import mongoose from "mongoose";

// ─────────────────────────────────────────────────────────────────────────────
//  WHAT THIS FILE DOES:
//
//  Defines the MongoDB document shape for every scheduled task.
//  This is the PERMANENT RECORD — survives restarts, queryable forever.
//  Redis holds the live execution state. MongoDB holds the full history.
//
//  WHO WRITES TO IT:
//    Controller  → creates the record when API receives the request
//    Worker      → updates status/startedAt/completedAt as job runs
// ─────────────────────────────────────────────────────────────────────────────

export interface ScheduledTaskDocument extends mongoose.Document {
  jobId:       string;                // links this record to the BullMQ job in Redis
  taskType:    "payroll" | "attendance";  // which function the worker will call
  payload:     Record<string, any>;   // the arguments passed to that function
  status:      "queued" | "delayed" | "active" | "completed" | "failed";
  scheduledAt: Date;                  // when it SHOULD run (the runAt you sent)
  startedAt?:  Date;                  // when the worker actually started it
  completedAt?: Date;                 // when the worker finished it
  error?:      string;               // error message if it failed
  createdAt:   Date;
  updatedAt:   Date;
}

const scheduledTaskSchema = new mongoose.Schema(
  {
    jobId:       { type: String, required: true, unique: true },
    taskType:    { type: String, enum: ["payroll", "attendance"], required: true },
    payload:     { type: mongoose.Schema.Types.Mixed, default: {} },
    status:      {
      type: String,
      // queued   = in Redis, waiting to run (immediate jobs)
      // delayed  = in Redis, timer counting down (future jobs)
      // active   = worker is running it RIGHT NOW
      // completed = worker finished successfully
      // failed   = worker threw an error
      enum: ["queued", "delayed", "active", "completed", "failed"],
      default: "queued",
    },
    scheduledAt:  { type: Date, required: true },  // the runAt you provided
    startedAt:    { type: Date },                   // set by worker on pickup
    completedAt:  { type: Date },                   // set by worker on finish
    error:        { type: String },                 // set by worker on failure
  },
  { timestamps: true }
);

export default mongoose.model<ScheduledTaskDocument>("ScheduledTask", scheduledTaskSchema);
