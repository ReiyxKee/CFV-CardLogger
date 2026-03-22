import type { PipelineStage } from "mongoose";
import { Types } from "mongoose";
import { CardModel } from "../models/Card.js";
import { InventoryModel } from "../models/Inventory.js";
import { RentalModel } from "../models/Rental.js";
import { getDeckUsageByInventoryKeys } from "./deckService.js";
import { parseInventoryKey } from "../utils/inventoryKey.js";

export function normalizeCanonicalName(name?: string): string | undefined {
  const normalized = name?.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized || undefined;
}

export async function ensureCardPlaceholder(inventoryKey: string): Promise<void> {
  const parsed = parseInventoryKey(inventoryKey);

  await CardModel.updateOne(
    { inventoryKey: parsed.inventoryKey },
    {
      $setOnInsert: {
        ...parsed,
        syncStatus: "unsynced",
      },
    },
    { upsert: true },
  );
}

export async function addInventory(
  userId: string,
  inventoryKey: string,
  amount: number,
): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Amount must be a positive integer.");
  }

  const parsed = parseInventoryKey(inventoryKey);
  await ensureCardPlaceholder(parsed.inventoryKey);
  await InventoryModel.updateOne(
    { userId: new Types.ObjectId(userId), inventoryKey: parsed.inventoryKey },
    {
      $setOnInsert: {
        userId: new Types.ObjectId(userId),
        inventoryKey: parsed.inventoryKey,
      },
      $inc: { amount },
    },
    { upsert: true },
  );
}

export async function removeInventory(
  userId: string,
  inventoryKey: string,
  amount: number,
): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("Amount must be a positive integer.");
  }

  const parsed = parseInventoryKey(inventoryKey);
  const inventory = await InventoryModel.findOne({
    userId: new Types.ObjectId(userId),
    inventoryKey: parsed.inventoryKey,
  });
  const rented = await getActiveRentalAmounts(userId, [parsed.inventoryKey]);
  const available = (inventory?.amount ?? 0) - (rented.get(parsed.inventoryKey) ?? 0);

  if (!inventory || available < amount) {
    throw new Error("Insufficient available stock.");
  }

  inventory.amount -= amount;
  await inventory.save();
}

export async function browseInventory(filters: {
  userId: string;
  code?: string;
  name?: string;
  nation?: string;
  grade?: string;
  syncStatus?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(filters.page ?? 1, 1);
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
  const match: Record<string, unknown> = {
    userId: new Types.ObjectId(filters.userId),
    amount: { $gt: 0 },
  };

  if (filters.code) {
    match.inventoryKey = { $regex: filters.code, $options: "i" };
  }

  const cardMatch: Record<string, unknown> = {};

  if (filters.name) cardMatch.name = { $regex: filters.name, $options: "i" };
  if (filters.nation) cardMatch.nation = filters.nation;
  if (filters.grade) cardMatch.grade = filters.grade;
  if (filters.syncStatus) cardMatch.syncStatus = filters.syncStatus;

  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $lookup: {
        from: "cards",
        localField: "inventoryKey",
        foreignField: "inventoryKey",
        as: "card",
      },
    },
    { $addFields: { card: { $arrayElemAt: ["$card", 0] } } },
    ...(Object.keys(cardMatch).length > 0
      ? [{ $match: Object.fromEntries(Object.entries(cardMatch).map(([key, value]) => [`card.${key}`, value])) }]
      : []),
    { $sort: { updatedAt: -1 as const, inventoryKey: 1 as const } },
    { $skip: (page - 1) * limit },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        inventoryKey: 1,
        amount: 1,
        card: {
          inventoryKey: "$card.inventoryKey",
          name: "$card.name",
          skillText: "$card.skillText",
          cardType: "$card.cardType",
          grade: "$card.grade",
          power: "$card.power",
          shield: "$card.shield",
          nation: "$card.nation",
          race: "$card.race",
          boosterName: "$card.boosterName",
          imageUrl: "$card.imageUrl",
          syncStatus: "$card.syncStatus",
          isTrigger: "$card.isTrigger",
          triggerType: "$card.triggerType",
          isSentinel: "$card.isSentinel",
        },
      },
    },
  ];

  const rows = await InventoryModel.aggregate(pipeline);
  const inventoryKeys = rows.map((row) => row.inventoryKey as string);
  const usage = await getDeckUsageByInventoryKeys(filters.userId, inventoryKeys);
  const rentals = await getActiveRentalAmounts(filters.userId, inventoryKeys);

  return rows
    .map((row) => {
      const rentedAmount = rentals.get(row.inventoryKey) ?? 0;
      const availableAmount = Math.max(0, Number(row.amount ?? 0) - rentedAmount);

      return {
        ...row,
        ownedAmount: row.amount,
        rentedAmount,
        amount: availableAmount,
        deckUsage: usage.get(row.inventoryKey) ?? [],
      };
    })
    .filter((row) => Number(row.amount ?? 0) > 0);
}

export async function browseInventoryMerged(filters: {
  userId: string;
  code?: string;
  name?: string;
  nation?: string;
  grade?: string;
  syncStatus?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(filters.page ?? 1, 1);
  const limit = Math.min(Math.max(filters.limit ?? 20, 1), 100);
  const match: Record<string, unknown> = {
    userId: new Types.ObjectId(filters.userId),
    amount: { $gt: 0 },
  };

  if (filters.code) match.inventoryKey = { $regex: filters.code, $options: "i" };

  const cardMatch: Record<string, unknown> = {};
  if (filters.name) cardMatch.name = { $regex: filters.name, $options: "i" };
  if (filters.nation) cardMatch.nation = filters.nation;
  if (filters.grade) cardMatch.grade = filters.grade;
  if (filters.syncStatus) cardMatch.syncStatus = filters.syncStatus;

  const pipeline: PipelineStage[] = [
    { $match: match },
    {
      $lookup: {
        from: "cards",
        localField: "inventoryKey",
        foreignField: "inventoryKey",
        as: "card",
      },
    },
    { $addFields: { card: { $arrayElemAt: ["$card", 0] } } },
    ...(Object.keys(cardMatch).length > 0
      ? [{ $match: Object.fromEntries(Object.entries(cardMatch).map(([key, value]) => [`card.${key}`, value])) as Record<string, unknown> }]
      : []),
    { $addFields: { canonicalGroup: { $ifNull: ["$card.canonicalName", "$inventoryKey"] } } },
    { $sort: { "card.lastSyncedAt": -1 as const, updatedAt: -1 as const, inventoryKey: 1 as const } },
    {
      $group: {
        _id: "$canonicalGroup",
        totalAmount: { $sum: "$amount" },
        representative: { $first: "$$ROOT" },
        prints: {
          $push: {
            inventoryKey: "$inventoryKey",
            amount: "$amount",
            rarity: "$card.rarity",
            syncStatus: "$card.syncStatus",
          },
        },
      },
    },
    { $sort: { "representative.card.name": 1 as const, _id: 1 as const } },
    { $skip: (page - 1) * limit },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        canonicalName: "$_id",
        inventoryKey: "$representative.inventoryKey",
        amount: "$totalAmount",
        prints: 1,
        card: {
          inventoryKey: "$representative.card.inventoryKey",
          name: "$representative.card.name",
          skillText: "$representative.card.skillText",
          cardType: "$representative.card.cardType",
          grade: "$representative.card.grade",
          power: "$representative.card.power",
          shield: "$representative.card.shield",
          nation: "$representative.card.nation",
          race: "$representative.card.race",
          boosterName: "$representative.card.boosterName",
          imageUrl: "$representative.card.imageUrl",
          syncStatus: "$representative.card.syncStatus",
          isTrigger: "$representative.card.isTrigger",
          triggerType: "$representative.card.triggerType",
          isSentinel: "$representative.card.isSentinel",
        },
      },
    },
  ];

  const rows = await InventoryModel.aggregate(pipeline);
  const printKeys = rows.flatMap((row) =>
    (row.prints as Array<{ inventoryKey: string }> | undefined)?.map((item) => item.inventoryKey) ?? [],
  );
  const usage = await getDeckUsageByInventoryKeys(filters.userId, printKeys);
  const rentals = await getActiveRentalAmounts(filters.userId, printKeys);

  return rows
    .map((row) => {
      const visiblePrints = (((row.prints as Array<Record<string, unknown>> | undefined) ?? [])
        .map((item) => {
          const ownedAmount = Number(item.amount ?? 0);
          const rentedAmount = rentals.get(String(item.inventoryKey)) ?? 0;
          const availableAmount = Math.max(0, ownedAmount - rentedAmount);

          return {
            ...item,
            ownedAmount,
            rentedAmount,
            amount: availableAmount,
            deckUsage: usage.get(String(item.inventoryKey)) ?? [],
          };
        })
        .filter((item) => Number(item.amount ?? 0) > 0)) as Array<
        Record<string, unknown> & {
          inventoryKey: string;
          amount: number;
          ownedAmount: number;
          rentedAmount: number;
          deckUsage: Array<Record<string, unknown>>;
        }
      >;

      return {
        ...row,
        ownedAmount: visiblePrints.reduce((sum, item) => sum + Number(item.ownedAmount ?? 0), 0),
        rentedAmount: visiblePrints.reduce((sum, item) => sum + Number(item.rentedAmount ?? 0), 0),
        amount: visiblePrints.reduce((sum, item) => sum + Number(item.amount ?? 0), 0),
        prints: visiblePrints,
        deckUsageSummary: visiblePrints.flatMap((item) => usage.get(String(item.inventoryKey)) ?? []),
      };
    })
    .filter((row) => Number(row.amount ?? 0) > 0 && (row.prints?.length ?? 0) > 0);
}

async function getActiveRentalAmounts(userId: string, inventoryKeys: string[]) {
  if (inventoryKeys.length === 0) {
    return new Map<string, number>();
  }

  const rentals = await RentalModel.aggregate<{ _id: string; amount: number }>([
    {
      $match: {
        userId: new Types.ObjectId(userId),
        isReturned: false,
        inventoryKey: { $in: inventoryKeys },
      },
    },
    { $group: { _id: "$inventoryKey", amount: { $sum: "$amount" } } },
  ]);

  return new Map(rentals.map((item) => [item._id, item.amount]));
}
