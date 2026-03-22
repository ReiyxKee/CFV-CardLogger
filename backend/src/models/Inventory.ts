import mongoose, { Schema, Types } from "mongoose";

export interface InventoryDocument {
  userId: Types.ObjectId;
  inventoryKey: string;
  amount: number;
  createdAt: Date;
  updatedAt: Date;
}

const InventorySchema = new Schema<InventoryDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    inventoryKey: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

InventorySchema.index({ userId: 1, inventoryKey: 1 }, { unique: true });

export const InventoryModel = mongoose.model<InventoryDocument>(
  "Inventory",
  InventorySchema,
);
