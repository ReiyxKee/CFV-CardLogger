import mongoose, { Schema } from "mongoose";

export interface UserDocument {
  username: string;
  passwordHash: string;
  isActive: boolean;
  mustResetPassword: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDocument>(
  {
    username: { type: String, required: true, unique: true, index: true, trim: true },
    passwordHash: { type: String, required: true },
    isActive: { type: Boolean, required: true, default: true },
    mustResetPassword: { type: Boolean, required: true, default: false },
  },
  { timestamps: true },
);

export const UserModel = mongoose.model<UserDocument>("User", UserSchema);
