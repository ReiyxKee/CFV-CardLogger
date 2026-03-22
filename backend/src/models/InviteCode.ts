import mongoose, { Schema, Types } from "mongoose";

export interface InviteCodeDocument {
  code: string;
  createdBy?: Types.ObjectId;
  usedBy?: Types.ObjectId;
  usedAt?: Date;
  disabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InviteCodeSchema = new Schema<InviteCodeDocument>(
  {
    code: { type: String, required: true, unique: true, index: true, trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    usedBy: { type: Schema.Types.ObjectId, ref: "User" },
    usedAt: Date,
    disabled: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

export const InviteCodeModel = mongoose.model<InviteCodeDocument>("InviteCode", InviteCodeSchema);
