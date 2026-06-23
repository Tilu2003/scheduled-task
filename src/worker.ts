// Standalone worker process — used by Kubernetes/KEDA (see k8s/05-task-worker-deployment.yaml)
// so the worker scales independently from the API.
//
// For the simple `npm run dev` local demo, app.ts imports task.worker.ts
// directly and runs everything in one process for convenience. In
// Kubernetes mode, THIS file is the container's entry point instead —
// the worker code itself (task.worker.ts) never changes between the
// two modes, only how it's started.
import dotenv from "dotenv";
dotenv.config();

import connectDB from "./db/connect";
import logger from "./logger";
import { taskWorker } from "./jobs/workers/task.worker";

(async () => {
  await connectDB();
  logger.info("[WorkerProcess] Standalone task worker process started");
})();

export { taskWorker };
