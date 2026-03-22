import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { Types } from "mongoose";
import { CardModel } from "../models/Card.js";
import { InventoryModel } from "../models/Inventory.js";
import { RentalModel } from "../models/Rental.js";
import { queueSync } from "../services/syncService.js";
import { parseInventoryKey } from "../utils/inventoryKey.js";

export const cardsRouter = Router();

cardsRouter.get("/:inventoryKey", requireAuth, async (req, res) => {
  try {
    const inventoryParam = String(req.params.inventoryKey);
    const { inventoryKey } = parseInventoryKey(
      inventoryParam.trim().toUpperCase(),
    );
    const userObjectId = new Types.ObjectId(req.user!.id);
    const [card, inventory, rentals] = await Promise.all([
      CardModel.findOne({ inventoryKey }).lean(),
      InventoryModel.findOne({ userId: userObjectId, inventoryKey }).lean(),
      RentalModel.aggregate<{ _id: string; amount: number }>([
        {
          $match: {
            userId: userObjectId,
            inventoryKey,
            isReturned: false,
          },
        },
        { $group: { _id: "$inventoryKey", amount: { $sum: "$amount" } } },
      ]),
    ]);

    if (!card) {
      res.status(404).json({ error: "Card not found." });
      return;
    }

    const rentedAmount = rentals[0]?.amount ?? 0;
    const ownedAmount = inventory?.amount ?? 0;

    res.json({
      inventoryKey,
      amount: Math.max(0, ownedAmount - rentedAmount),
      ownedAmount,
      rentedAmount,
      card,
    });
  } catch (error) {
    res
      .status(500)
      .json({ error: error instanceof Error ? error.message : "Server error." });
  }
});

cardsRouter.post("/:inventoryKey/sync", requireAuth, async (req, res) => {
  try {
    const inventoryParam = String(req.params.inventoryKey);
    const { inventoryKey } = parseInventoryKey(
      inventoryParam.trim().toUpperCase(),
    );
    const force = req.query.force !== "false";
    const result = await queueSync(inventoryKey, force);
    res.json({ ok: true, ...result });
  } catch (error) {
    res
      .status(500)
      .json({ error: error instanceof Error ? error.message : "Server error." });
  }
});
