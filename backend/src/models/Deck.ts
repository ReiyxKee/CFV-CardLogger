import mongoose, { Schema, Types } from "mongoose";

export interface DeckEntry {
  inventoryKey: string;
  canonicalName: string;
  amount: number;
}

export interface DeckValidation {
  isLegal: boolean;
  errors: string[];
  warnings: string[];
  mainCount: number;
  rideCount: number;
  nation?: string;
  canonicalCounts: Record<string, number>;
  triggerCounts: {
    total: number;
    heal: number;
    front: number;
    critical: number;
    draw: number;
  };
  sentinelCount: number;
  ownershipIssues: Array<{
    inventoryKey: string;
    owned: number;
    used: number;
  }>;
}

export interface DeckDocument {
  userId: Types.ObjectId;
  name: string;
  isDraft: boolean;
  remark?: string;
  nation?: string;
  mainDeck: DeckEntry[];
  rideDeck: DeckEntry[];
  validationSnapshot?: DeckValidation;
  createdAt: Date;
  updatedAt: Date;
}

const DeckEntrySchema = new Schema<DeckEntry>(
  {
    inventoryKey: { type: String, required: true },
    canonicalName: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const DeckValidationSchema = new Schema<DeckValidation>(
  {
    isLegal: { type: Boolean, required: true },
    errors: { type: [String], required: true, default: [] },
    warnings: { type: [String], required: true, default: [] },
    mainCount: { type: Number, required: true, default: 0 },
    rideCount: { type: Number, required: true, default: 0 },
    nation: String,
    canonicalCounts: { type: Schema.Types.Mixed, default: {} },
    triggerCounts: {
      total: { type: Number, required: true, default: 0 },
      heal: { type: Number, required: true, default: 0 },
      front: { type: Number, required: true, default: 0 },
      critical: { type: Number, required: true, default: 0 },
      draw: { type: Number, required: true, default: 0 },
    },
    sentinelCount: { type: Number, required: true, default: 0 },
    ownershipIssues: {
      type: [
        new Schema(
          {
            inventoryKey: { type: String, required: true },
            owned: { type: Number, required: true },
            used: { type: Number, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { _id: false },
);

const DeckSchema = new Schema<DeckDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, index: true },
    isDraft: { type: Boolean, required: true, default: true, index: true },
    remark: String,
    nation: { type: String, index: true },
    mainDeck: { type: [DeckEntrySchema], default: [] },
    rideDeck: { type: [DeckEntrySchema], default: [] },
    validationSnapshot: DeckValidationSchema,
  },
  { timestamps: true },
);

DeckSchema.index({ userId: 1, updatedAt: -1 });

export const DeckModel = mongoose.model<DeckDocument>("Deck", DeckSchema);
