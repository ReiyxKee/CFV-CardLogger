import { Router } from "express";
import { requireAuth, requireSuperadmin } from "../middleware/auth.js";
import {
  changePassword,
  createInviteCode,
  login,
  resetUserPassword,
  signup,
} from "../services/authService.js";

export const authRouter = Router();

authRouter.post("/signup", async (req, res) => {
  try {
    const result = await signup(req.body);
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

authRouter.post("/login", async (req, res) => {
  try {
    const result = await login(req.body);
    res.json(result);
  } catch (error) {
    res.status(401).json({ error: error instanceof Error ? error.message : "Unauthorized." });
  }
});

authRouter.post("/change-password", requireAuth, async (req, res) => {
  try {
    const result = await changePassword({
      user: req.user!,
      currentPassword: String(req.body.currentPassword ?? ""),
      newPassword: String(req.body.newPassword ?? ""),
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

authRouter.post("/superadmin/reset-password", requireAuth, requireSuperadmin, async (req, res) => {
  try {
    const result = await resetUserPassword({
      username: String(req.body.username ?? ""),
      newPassword: String(req.body.newPassword ?? ""),
      mustResetPassword: req.body.mustResetPassword !== false,
    });
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});

authRouter.post("/superadmin/invite-codes", requireAuth, requireSuperadmin, async (req, res) => {
  try {
    const result = await createInviteCode({
      createdBy: req.user?.isSuperadmin ? undefined : req.user?.id,
    });
    res.status(201).json(result);
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Bad request." });
  }
});
