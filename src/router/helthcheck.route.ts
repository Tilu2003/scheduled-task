import { Express } from "express";

export default function (app: Express) {

  app.get("/health", (_req, res) => {
    res.send({ status: "ok", time: new Date().toISOString() });
  });

  // GET /time?addMinutes=N  — helper endpoint, not needed anymore but kept for debugging
  app.get("/time", (req, res) => {
    const addMinutes = Number(req.query.addMinutes) || 1;
    const now        = new Date();
    const future     = new Date(now.getTime() + addMinutes * 60 * 1000);
    res.send({
      currentTime:  now.toISOString(),
      runAt:        future.toISOString(),
      addedMinutes: addMinutes,
    });
  });
}