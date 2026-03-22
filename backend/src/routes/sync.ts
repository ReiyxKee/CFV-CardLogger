import { Router } from "express";
import { requireAuth, requireSuperadmin } from "../middleware/auth.js";
import { runPendingSyncJobs } from "../services/syncService.js";

export const syncRouter = Router();

syncRouter.post("/run-pending", requireAuth, requireSuperadmin, async (_req, res) => {
  try {
    const processed = await runPendingSyncJobs();
    res.json({ ok: true, processed });
  } catch (error) {
    res
      .status(500)
      .json({ error: error instanceof Error ? error.message : "Server error." });
  }
});
