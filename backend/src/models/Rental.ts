import mongoose, { Schema, Types } from "mongoose";

export interface RentalDocument {
  userId: Types.ObjectId;
  inventoryKey: string;
  canonicalName: string;
  amount: number;
  borrowerName: string;
  remark?: string;
  isReturned: boolean;
  returnedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RentalSchema = new Schema<RentalDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    inventoryKey: { type: String, required: true, index: true },
    canonicalName: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    borrowerName: { type: String, required: true, trim: true },
    remark: String,
    isReturned: { type: Boolean, required: true, default: false, index: true },
    returnedAt: Date,
  },
  { timestamps: true },
);

export const RentalModel = mongoose.model<RentalDocument>("Rental", RentalSchema);
