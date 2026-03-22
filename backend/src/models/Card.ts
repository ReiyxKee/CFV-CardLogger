import mongoose, { Schema } from "mongoose";

export type SyncStatus =
  | "unsynced"
  | "pending"
  | "synced"
  | "failed"
  | "not_found";

export interface CardDocument {
  inventoryKey: string;
  setCode: string;
  cardNo: string;
  rarity: string;
  cardQueryCodeEn: string;
  cardQueryCodeJp: string;
  name?: string;
  skillText?: string;
  cardType?: string;
  grade?: string;
  power?: string;
  shield?: string;
  nation?: string;
  race?: string;
  boosterName?: string;
  imageUrl?: string;
  sourceImageUrl?: string;
  canonicalName?: string;
  unitClass?: string;
  triggerType?: "heal" | "critical" | "draw" | "front" | "none";
  isTrigger?: boolean;
  isSentinel?: boolean;
  sourceLocale?: "en" | "jp";
  syncStatus: SyncStatus;
  lastSyncedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CardSchema = new Schema<CardDocument>(
  {
    inventoryKey: { type: String, required: true, unique: true, index: true },
    setCode: { type: String, required: true, index: true },
    cardNo: { type: String, required: true, index: true },
    rarity: { type: String, required: true },
    cardQueryCodeEn: { type: String, required: true },
    cardQueryCodeJp: { type: String, required: true },
    name: { type: String, index: true },
    skillText: String,
    cardType: { type: String, index: true },
    grade: { type: String, index: true },
    power: String,
    shield: String,
    nation: { type: String, index: true },
    race: String,
    boosterName: String,
    imageUrl: String,
    sourceImageUrl: String,
    canonicalName: { type: String, index: true },
    unitClass: String,
    triggerType: { type: String, enum: ["heal", "critical", "draw", "front", "none"] },
    isTrigger: Boolean,
    isSentinel: Boolean,
    sourceLocale: { type: String, enum: ["en", "jp"] },
    syncStatus: {
      type: String,
      enum: ["unsynced", "pending", "synced", "failed", "not_found"],
      default: "unsynced",
      index: true,
    },
    lastSyncedAt: Date,
  },
  { timestamps: true },
);

export const CardModel = mongoose.model<CardDocument>("Card", CardSchema);
