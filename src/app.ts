import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import connectDB from "./db/connect";
import { helthcheckRoute, scheduledTaskRoutes } from "./router";
import logger from "./logger";

import "./jobs/queues";

dotenv.config();

const host: string = String(process.env.HOST);
const port: number = Number(process.env.PORT);

const app = express();

app.use(cors({ origin: "*", credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.listen(port, async () => {
  logger.info(`Server listening at http://${host}:${port}`);
  await connectDB();

  helthcheckRoute(app);
  scheduledTaskRoutes(app);

  logger.info("");
  logger.info("API ready — no auth required. Make sure the worker is");
  logger.info("also running (npm run dev runs both together).");
  logger.info("Try in Postman:");
  logger.info(`  POST http://${host}:${port}/${process.env.ROUT_PREFIX}/scheduled-tasks/demo/burst`);
  logger.info(`  body: { "count": 15 }`);
  logger.info(`  GET  http://${host}:${port}/${process.env.ROUT_PREFIX}/scheduled-tasks`);
  logger.info("  see README.md for the full walkthrough");
});
