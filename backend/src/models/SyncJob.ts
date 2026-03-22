import mongoose, { Schema } from "mongoose";

export interface SyncJobDocument {
  inventoryKey: string;
  status: "pending" | "running" | "done" | "failed" | "not_found";
  attempts: number;
  lastError?: string;
  requestedAt: Date;
  updatedAt: Date;
}

const SyncJobSchema = new Schema<SyncJobDocument>(
  {
    inventoryKey: { type: String, required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["pending", "running", "done", "failed", "not_found"],
      default: "pending",
      index: true,
    },
    attempts: { type: Number, default: 0 },
    lastError: String,
    requestedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export const SyncJobModel = mongoose.model<SyncJobDocument>(
  "SyncJob",
  SyncJobSchema,
);
