import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { env } from "../config/env.js";
import { InviteCodeModel } from "../models/InviteCode.js";
import { UserModel } from "../models/User.js";
import { signAuthToken, type AuthUser } from "../middleware/auth.js";

function withPepper(password: string): string {
  return `${password}${env.authPasswordPepper}`;
}

function generateInviteCode() {
  return `VG-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(withPepper(password), 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(withPepper(password), hash);
}

export async function signup(input: {
  username: string;
  password: string;
  inviteCode: string;
}) {
  const username = input.username.trim().toLowerCase();
  const inviteCode = input.inviteCode.trim().toUpperCase();

  if (!username || !input.password || !inviteCode) {
    throw new Error("Username, password, and invite code are required.");
  }

  const invite = await InviteCodeModel.findOne({ code: inviteCode });

  if (!invite || invite.disabled || invite.usedBy) {
    throw new Error("Invite code is invalid or already used.");
  }

  const existing = await UserModel.findOne({ username });

  if (existing) {
    throw new Error("Username already exists.");
  }

  const user = await UserModel.create({
    username,
    passwordHash: await hashPassword(input.password),
  });

  invite.usedBy = user._id as Types.ObjectId;
  invite.usedAt = new Date();
  await invite.save();

  return buildAuthResponse({
    id: String(user._id),
    username: user.username,
    isSuperadmin: false,
    mustResetPassword: user.mustResetPassword,
  });
}

export async function login(input: { username: string; password: string }) {
  const username = input.username.trim().toLowerCase();

  if (
    username === env.superadminUsername.toLowerCase() &&
    (await verifyPassword(input.password, env.superadminPasswordHash))
  ) {
    return buildAuthResponse({
      id: "superadmin",
      username: env.superadminUsername,
      isSuperadmin: true,
      mustResetPassword: false,
    });
  }

  const user = await UserModel.findOne({ username });

  if (!user || !user.isActive) {
    throw new Error("Invalid credentials.");
  }

  const valid = await verifyPassword(input.password, user.passwordHash);

  if (!valid) {
    throw new Error("Invalid credentials.");
  }

  return buildAuthResponse({
    id: String(user._id),
    username: user.username,
    isSuperadmin: false,
    mustResetPassword: user.mustResetPassword,
  });
}

export async function changePassword(input: {
  user: AuthUser;
  currentPassword: string;
  newPassword: string;
}) {
  if (input.user.isSuperadmin) {
    throw new Error("Superadmin password change is not supported from app UI.");
  }

  const user = await UserModel.findById(input.user.id);

  if (!user) {
    throw new Error("User not found.");
  }

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);

  if (!valid) {
    throw new Error("Current password is incorrect.");
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.mustResetPassword = false;
  await user.save();

  return buildAuthResponse({
    id: String(user._id),
    username: user.username,
    isSuperadmin: false,
    mustResetPassword: false,
  });
}

export async function resetUserPassword(input: {
  username: string;
  newPassword: string;
  mustResetPassword?: boolean;
}) {
  const username = input.username.trim().toLowerCase();
  const user = await UserModel.findOne({ username });

  if (!user) {
    throw new Error("User not found.");
  }

  user.passwordHash = await hashPassword(input.newPassword);
  user.mustResetPassword = input.mustResetPassword ?? true;
  await user.save();

  return { ok: true };
}

export async function createInviteCode(input: { createdBy?: string }) {
  let code = generateInviteCode();

  while (await InviteCodeModel.exists({ code })) {
    code = generateInviteCode();
  }

  const invite = await InviteCodeModel.create({
    code,
    createdBy:
      input.createdBy && Types.ObjectId.isValid(input.createdBy)
        ? new Types.ObjectId(input.createdBy)
        : undefined,
  });

  return {
    code: invite.code,
    createdAt: invite.createdAt,
  };
}

function buildAuthResponse(user: AuthUser) {
  return {
    token: signAuthToken(user),
    user,
  };
}
