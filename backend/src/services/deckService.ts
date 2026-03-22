import { Types } from "mongoose";
import { CardModel } from "../models/Card.js";
import { DeckModel, type DeckEntry, type DeckValidation } from "../models/Deck.js";
import { InventoryModel } from "../models/Inventory.js";
import { RentalModel } from "../models/Rental.js";

type DeckPayload = {
  name: string;
  isDraft: boolean;
  remark?: string;
  mainDeck: DeckEntry[];
  rideDeck: DeckEntry[];
};

function normalizeEntry(entry: DeckEntry): DeckEntry {
  return {
    inventoryKey: entry.inventoryKey.trim().toUpperCase(),
    canonicalName: entry.canonicalName.trim().toLowerCase(),
    amount: Number(entry.amount),
  };
}

function sumEntries(entries: DeckEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

async function getAvailableByKey(userId: string, inventoryKeys: string[]) {
  const [inventory, rentals] = await Promise.all([
    InventoryModel.find({
      userId: new Types.ObjectId(userId),
      inventoryKey: { $in: inventoryKeys },
    }).lean(),
    RentalModel.aggregate<{ _id: string; amount: number }>([
      {
        $match: {
          userId: new Types.ObjectId(userId),
          isReturned: false,
          inventoryKey: { $in: inventoryKeys },
        },
      },
      { $group: { _id: "$inventoryKey", amount: { $sum: "$amount" } } },
    ]),
  ]);

  const rentalMap = new Map(rentals.map((item) => [item._id, item.amount]));

  return new Map(
    inventory.map((item) => [
      item.inventoryKey,
      Math.max(0, item.amount - (rentalMap.get(item.inventoryKey) ?? 0)),
    ]),
  );
}

export async function validateDeck(userId: string, payload: DeckPayload): Promise<DeckValidation> {
  const mainDeck = payload.mainDeck.map(normalizeEntry);
  const rideDeck = payload.rideDeck.map(normalizeEntry);
  const allEntries = [...mainDeck, ...rideDeck];
  const errors: string[] = [];
  const warnings: string[] = [];
  const mainCount = sumEntries(mainDeck);
  const rideCount = sumEntries(rideDeck);
  const inventoryKeys = [...new Set(allEntries.map((entry) => entry.inventoryKey))];
  const [cards, availableByKey] = await Promise.all([
    CardModel.find({ inventoryKey: { $in: inventoryKeys } }).lean(),
    getAvailableByKey(userId, inventoryKeys),
  ]);

  const cardByKey = new Map(cards.map((card) => [card.inventoryKey, card]));
  const canonicalCounts: Record<string, number> = {};
  const ownershipRequested: Record<string, number> = {};
  const nations = new Set<string>();
  const triggerCounts = { total: 0, heal: 0, front: 0, critical: 0, draw: 0 };
  let sentinelCount = 0;
  const ownershipIssues: Array<{ inventoryKey: string; owned: number; used: number }> = [];

  for (const entry of allEntries) {
    canonicalCounts[entry.canonicalName] = (canonicalCounts[entry.canonicalName] ?? 0) + entry.amount;
    ownershipRequested[entry.inventoryKey] = (ownershipRequested[entry.inventoryKey] ?? 0) + entry.amount;

    const card = cardByKey.get(entry.inventoryKey);
    if (!card) {
      errors.push(`Missing card metadata for ${entry.inventoryKey}.`);
      continue;
    }

    if (card.nation && card.nation !== "none") nations.add(card.nation);
    if (card.isTrigger) {
      triggerCounts.total += entry.amount;
      if (card.triggerType === "heal") triggerCounts.heal += entry.amount;
      if (card.triggerType === "front") triggerCounts.front += entry.amount;
      if (card.triggerType === "critical") triggerCounts.critical += entry.amount;
      if (card.triggerType === "draw") triggerCounts.draw += entry.amount;
    }
    if (card.isSentinel) sentinelCount += entry.amount;
  }

  for (const [canonicalName, count] of Object.entries(canonicalCounts)) {
    if (count > 4) errors.push(`Canonical card ${canonicalName} exceeds 4 copies.`);
  }

  for (const [inventoryKey, used] of Object.entries(ownershipRequested)) {
    const owned = availableByKey.get(inventoryKey) ?? 0;
    if (used > owned) {
      ownershipIssues.push({ inventoryKey, owned, used });
      errors.push(`${inventoryKey} uses ${used} but only ${owned} available.`);
    }
  }

  if (mainCount !== 50) errors.push(`Main deck must contain exactly 50 cards. Current: ${mainCount}.`);
  if (rideCount !== 4) errors.push(`Ride deck must contain exactly 4 cards. Current: ${rideCount}.`);
  if (nations.size > 1) errors.push("Deck contains multiple nations.");
  if (triggerCounts.total > 16) errors.push(`Trigger total exceeds 16 (${triggerCounts.total}).`);
  if (triggerCounts.heal > 4) errors.push(`Heal triggers exceed 4 (${triggerCounts.heal}).`);
  if (triggerCounts.front > 8) errors.push(`Front triggers exceed 8 (${triggerCounts.front}).`);
  if (triggerCounts.critical > 8) errors.push(`Critical triggers exceed 8 (${triggerCounts.critical}).`);
  if (triggerCounts.draw > 8) errors.push(`Draw triggers exceed 8 (${triggerCounts.draw}).`);
  if (sentinelCount > 4) errors.push(`Sentinels exceed 4 (${sentinelCount}).`);

  if (payload.isDraft && errors.length > 0) warnings.push(...errors);

  return {
    isLegal: payload.isDraft ? false : errors.length === 0,
    errors: payload.isDraft ? [] : errors,
    warnings,
    mainCount,
    rideCount,
    nation: nations.size === 1 ? [...nations][0] : nations.size === 0 ? "none" : undefined,
    canonicalCounts,
    triggerCounts,
    sentinelCount,
    ownershipIssues,
  };
}

async function persistDeck(userId: string, id: string | null, payload: DeckPayload) {
  const mainDeck = payload.mainDeck.map(normalizeEntry);
  const rideDeck = payload.rideDeck.map(normalizeEntry);
  const validation = await validateDeck(userId, { ...payload, mainDeck, rideDeck });

  if (!payload.isDraft && validation.errors.length > 0) {
    throw new Error(validation.errors[0] ?? "Deck is not legal.");
  }

  const document = {
    userId: new Types.ObjectId(userId),
    name: payload.name.trim(),
    isDraft: payload.isDraft,
    remark: payload.remark?.trim() || undefined,
    nation: validation.nation,
    mainDeck,
    rideDeck,
    validationSnapshot: validation,
  };

  if (!id) return DeckModel.create(document);

  const updated = await DeckModel.findOneAndUpdate(
    { _id: id, userId: new Types.ObjectId(userId) },
    document,
    { new: true, runValidators: true },
  );

  if (!updated) throw new Error("Deck not found.");
  return updated;
}

export function createDeck(userId: string, payload: DeckPayload) {
  return persistDeck(userId, null, payload);
}

export function updateDeck(userId: string, id: string, payload: DeckPayload) {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid deck id.");
  return persistDeck(userId, id, payload);
}

export async function listDecks(userId: string) {
  return DeckModel.find({ userId: new Types.ObjectId(userId) }).sort({ updatedAt: -1 }).lean();
}

export async function getDeck(userId: string, id: string) {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid deck id.");
  const deck = await DeckModel.findOne({ _id: id, userId: new Types.ObjectId(userId) }).lean();
  if (!deck) throw new Error("Deck not found.");
  return deck;
}

export async function deleteDeck(userId: string, id: string) {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid deck id.");
  const deleted = await DeckModel.findOneAndDelete({ _id: id, userId: new Types.ObjectId(userId) });
  if (!deleted) throw new Error("Deck not found.");
}

export async function getDeckUsageByInventoryKeys(userId: string, inventoryKeys: string[]) {
  if (inventoryKeys.length === 0) {
    return new Map<string, Array<Record<string, unknown>>>();
  }

  const decks = await DeckModel.find({
    userId: new Types.ObjectId(userId),
    $or: [
      { "mainDeck.inventoryKey": { $in: inventoryKeys } },
      { "rideDeck.inventoryKey": { $in: inventoryKeys } },
    ],
  }).lean();

  const usage = new Map<string, Array<Record<string, unknown>>>();

  for (const deck of decks) {
    for (const [section, entries] of [
      ["main", deck.mainDeck],
      ["ride", deck.rideDeck],
    ] as const) {
      for (const entry of entries) {
        if (!inventoryKeys.includes(entry.inventoryKey)) continue;
        const current = usage.get(entry.inventoryKey) ?? [];
        current.push({
          deckId: String(deck._id),
          deckName: deck.name,
          isDraft: deck.isDraft,
          section,
          amount: entry.amount,
          inventoryKey: entry.inventoryKey,
        });
        usage.set(entry.inventoryKey, current);
      }
    }
  }

  return usage;
}
