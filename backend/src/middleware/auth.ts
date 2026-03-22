import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export type AuthUser = {
  id: string;
  username: string;
  isSuperadmin: boolean;
  mustResetPassword: boolean;
};

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(user, env.authJwtSecret, { expiresIn: "14d" });
}

function parseAuthHeader(header?: string): string | null {
  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  return header.slice("Bearer ".length);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = parseAuthHeader(req.header("authorization"));

  if (!token) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }

  try {
    const payload = jwt.verify(token, env.authJwtSecret) as AuthUser;
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: "Invalid auth token." });
  }
}

export function requireSuperadmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user?.isSuperadmin) {
    res.status(403).json({ error: "Superadmin required." });
    return;
  }

  next();
}
