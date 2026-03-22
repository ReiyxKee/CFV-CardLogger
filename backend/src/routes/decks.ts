import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  createDeck,
  deleteDeck,
  getDeck,
  listDecks,
  updateDeck,
} from "../services/deckService.js";

export const decksRouter = Router();

decksRouter.get("/", requireAuth, async (req, res) => {
  try {
    const decks = await listDecks(req.user!.id);
    res.json({ items: decks });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Server error." });
  }
});

decksRouter.post("/", requireAuth, async (req, res) => {
  try {
    const deck = await createDeck(req.user!.id, req.body);
    res.status(201).json(deck);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

decksRouter.get("/:id", requireAuth, async (req, res) => {
  try {
    const deck = await getDeck(req.user!.id, String(req.params.id));
    res.json(deck);
  } catch (error) {
    res.status(404).json({ error: error instanceof Error ? error.message : "Not found." });
  }
});

decksRouter.put("/:id", requireAuth, async (req, res) => {
  try {
    const deck = await updateDeck(req.user!.id, String(req.params.id), req.body);
    res.json(deck);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

decksRouter.delete("/:id", requireAuth, async (req, res) => {
  try {
    await deleteDeck(req.user!.id, String(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    res.status(404).json({ error: error instanceof Error ? error.message : "Not found." });
  }
});
