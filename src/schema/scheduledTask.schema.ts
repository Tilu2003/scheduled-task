import { object, string, number } from "yup";

export const scheduleTaskSchema = object({
  body: object({
    taskType: string()
      .oneOf(["payroll", "attendance"], "taskType must be 'payroll' or 'attendance'")
      .required("taskType is required"),

    payload: object().required("payload is required"),

    scheduleDate: string()
      .optional()
      .matches(/^\d{4}-\d{2}-\d{2}$/, "scheduleDate must be YYYY-MM-DD format"),

    scheduleTime: string()
      .optional()
      .matches(/^\d{2}:\d{2}$/, "scheduleTime must be HH:MM format (24hr)"),

    timezone: string().optional(),
  }),
});

export const getJobStatusSchema = object({
  params: object({
    jobId: string().required("jobId is required"),
  }),
});

export const demoBurstSchema = object({
  body: object({
    count: number().positive().max(500).optional(),
  }),
});