import { CardModel } from "../models/Card.js";
import { SyncJobModel } from "../models/SyncJob.js";
import {
  deriveIsSentinel,
  deriveTriggerType,
  deriveUnitClass,
  normalizeNation,
} from "./cardMetadata.js";
import { normalizeCanonicalName } from "./inventoryService.js";
import { ensureCardPlaceholder } from "./inventoryService.js";
import { scrapeCard } from "./cardScraper.js";
import { cacheCardImage } from "./imageStore.js";
import { parseInventoryKey } from "../utils/inventoryKey.js";

const RARITY_RANK: Record<string, number> = {
  SEC: 100,
  DSR: 95,
  FFR: 90,
  SR: 80,
  RRR: 70,
  RRRPLUS: 69,
  RR: 60,
  R: 50,
  C: 40,
};

function rarityRank(rarity?: string): number {
  if (!rarity) {
    return 0;
  }

  return RARITY_RANK[rarity.replace(/[^A-Z]/g, "")] ?? 10;
}

async function refreshCanonicalImage(
  canonicalName: string,
  currentCard: {
    inventoryKey: string;
    rarity: string;
    imageUrl?: string;
    sourceImageUrl?: string;
    lastSyncedAt?: Date;
  },
): Promise<string | undefined> {
  const syncedCards = (await CardModel.find({
    canonicalName,
    syncStatus: "synced",
  })
    .select("inventoryKey rarity sourceImageUrl imageUrl lastSyncedAt")
    .lean()) as Array<{
    inventoryKey: string;
    rarity?: string;
    sourceImageUrl?: string;
    imageUrl?: string;
    lastSyncedAt?: Date;
  }>;

  const highest = [...syncedCards, currentCard]
    .filter((card) => card.sourceImageUrl || card.imageUrl)
    .sort((left, right) => {
      const rarityDiff = rarityRank(right.rarity) - rarityRank(left.rarity);

      if (rarityDiff !== 0) {
        return rarityDiff;
      }

      const rightTime = right.lastSyncedAt instanceof Date ? right.lastSyncedAt.getTime() : 0;
      const leftTime = left.lastSyncedAt instanceof Date ? left.lastSyncedAt.getTime() : 0;

      return rightTime - leftTime;
    })[0];

  if (!highest) {
    return undefined;
  }

  const cached = await cacheCardImage(
    canonicalName,
    highest.sourceImageUrl ?? highest.imageUrl,
  );

  if (!cached.imageUrl) {
    return highest.imageUrl;
  }

  await CardModel.updateMany(
    { canonicalName },
    {
      $set: {
        imageUrl: cached.imageUrl,
      },
    },
  );

  return cached.imageUrl;
}

export async function queueSync(inventoryKey: string, force = false) {
  const parsed = parseInventoryKey(inventoryKey);
  await ensureCardPlaceholder(parsed.inventoryKey);

  const card = await CardModel.findOne({ inventoryKey: parsed.inventoryKey });

  if (!card) {
    throw new Error("Card placeholder was not created.");
  }

  if (card.syncStatus === "synced" && !force) {
    return { status: "synced", message: "Card already synced." };
  }

  await CardModel.updateOne(
    { inventoryKey: parsed.inventoryKey },
    {
      $set: {
        syncStatus: "pending",
      },
      ...(force
        ? {
            $unset: {
              name: "",
              skillText: "",
              cardType: "",
              grade: "",
              power: "",
              shield: "",
              nation: "",
              race: "",
              boosterName: "",
              imageUrl: "",
              sourceLocale: "",
            },
          }
        : {}),
    },
  );

  await SyncJobModel.updateOne(
    { inventoryKey: parsed.inventoryKey },
    {
      $set: {
        status: "pending",
        lastError: undefined,
        requestedAt: new Date(),
      },
      $setOnInsert: {
        attempts: 0,
      },
    },
    { upsert: true },
  );

  await processSyncJob(parsed.inventoryKey);

  const refreshed = await CardModel.findOne({
    inventoryKey: parsed.inventoryKey,
  }).lean();
  return { status: refreshed?.syncStatus ?? "pending" };
}

export async function processSyncJob(inventoryKey: string): Promise<void> {
  const card = await CardModel.findOne({ inventoryKey });

  if (!card) {
    throw new Error("Card does not exist.");
  }

  await SyncJobModel.updateOne(
    { inventoryKey },
    { $set: { status: "running" }, $inc: { attempts: 1 } },
  );

  try {
    const scraped = await scrapeCard(card.cardQueryCodeEn, card.cardQueryCodeJp);

    if (!scraped) {
      await CardModel.updateOne(
        { inventoryKey },
        { $set: { syncStatus: "not_found" } },
      );
      await SyncJobModel.updateOne(
        { inventoryKey },
        { $set: { status: "not_found", lastError: "Card not found." } },
      );
      return;
    }

    const canonicalName = normalizeCanonicalName(scraped.name);

    await CardModel.updateOne(
      { inventoryKey },
      {
        $set: {
          ...scraped,
          canonicalName,
          nation: normalizeNation(scraped.nation),
          unitClass: deriveUnitClass(scraped.cardType),
          triggerType: deriveTriggerType(scraped.cardType, scraped.skillText),
          isTrigger: deriveTriggerType(scraped.cardType, scraped.skillText) !== "none",
          isSentinel: deriveIsSentinel(scraped.skillText),
          syncStatus: "synced",
          lastSyncedAt: new Date(),
        },
      },
    );

    if (canonicalName) {
      const canonicalImageUrl = await refreshCanonicalImage(canonicalName, {
        inventoryKey,
        rarity: card.rarity,
        sourceImageUrl: scraped.sourceImageUrl ?? scraped.imageUrl,
      });

      if (canonicalImageUrl) {
        await CardModel.updateOne(
          { inventoryKey },
          {
            $set: {
              imageUrl: canonicalImageUrl,
            },
          },
        );
      }
    }

    await SyncJobModel.updateOne(
      { inventoryKey },
      { $set: { status: "done", lastError: undefined } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected sync error.";
    await CardModel.updateOne(
      { inventoryKey },
      { $set: { syncStatus: "failed" } },
    );
    await SyncJobModel.updateOne(
      { inventoryKey },
      { $set: { status: "failed", lastError: message } },
    );
    throw error;
  }
}

export async function runPendingSyncJobs(): Promise<number> {
  const jobs = await SyncJobModel.find({
    status: { $in: ["pending", "failed"] },
    attempts: { $lt: 3 },
  })
    .sort({ requestedAt: 1 })
    .limit(25);

  let processed = 0;

  for (const job of jobs) {
    await processSyncJob(job.inventoryKey);
    processed += 1;
  }

  return processed;
}
