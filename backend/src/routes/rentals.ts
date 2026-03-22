import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { createRental, listRentals, returnRental } from "../services/rentalService.js";

export const rentalsRouter = Router();

rentalsRouter.get("/", requireAuth, async (req, res) => {
  try {
    const items = await listRentals(req.user!.id);
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Server error." });
  }
});

rentalsRouter.post("/", requireAuth, async (req, res) => {
  try {
    const rental = await createRental({
      userId: req.user!.id,
      inventoryKey: String(req.body.inventoryKey ?? "").trim().toUpperCase(),
      canonicalName: String(req.body.canonicalName ?? "").trim().toLowerCase(),
      amount: Number(req.body.amount ?? 0),
      borrowerName: String(req.body.borrowerName ?? ""),
      remark: String(req.body.remark ?? ""),
    });
    res.status(201).json(rental);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

rentalsRouter.put("/:id/return", requireAuth, async (req, res) => {
  try {
    const rental = await returnRental(req.user!.id, String(req.params.id));
    res.json(rental);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});
