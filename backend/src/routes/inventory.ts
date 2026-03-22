import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  addInventory,
  browseInventoryMerged,
  browseInventory,
  removeInventory,
} from "../services/inventoryService.js";

export const inventoryRouter = Router();

inventoryRouter.post("/add", requireAuth, async (req, res) => {
  try {
    const { inventoryKey, amount } = req.body as {
      inventoryKey?: string;
      amount?: number;
    };

    if (!inventoryKey) {
      res.status(400).json({ error: "inventoryKey is required." });
      return;
    }

    await addInventory(req.user!.id, inventoryKey.trim().toUpperCase(), Number(amount));
    res.json({ ok: true });
  } catch (error) {
    res
      .status(400)
      .json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

inventoryRouter.post("/remove", requireAuth, async (req, res) => {
  try {
    const { inventoryKey, amount } = req.body as {
      inventoryKey?: string;
      amount?: number;
    };

    if (!inventoryKey) {
      res.status(400).json({ error: "inventoryKey is required." });
      return;
    }

    await removeInventory(req.user!.id, inventoryKey.trim().toUpperCase(), Number(amount));
    res.json({ ok: true });
  } catch (error) {
    res
      .status(400)
      .json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

inventoryRouter.get("/browse", requireAuth, async (req, res) => {
  try {
    const filters = {
      userId: req.user!.id,
      code: req.query.code?.toString(),
      name: req.query.name?.toString(),
      nation: req.query.nation?.toString(),
      grade: req.query.grade?.toString(),
      syncStatus: req.query.syncStatus?.toString(),
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    };
    const mode = req.query.mode?.toString() === "merged" ? "merged" : "prints";
    const rows =
      mode === "merged"
        ? await browseInventoryMerged(filters)
        : await browseInventory(filters);
    res.json({ items: rows });
  } catch (error) {
    res
      .status(500)
      .json({ error: error instanceof Error ? error.message : "Server error." });
  }
});
