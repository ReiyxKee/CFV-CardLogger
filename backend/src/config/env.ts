import dotenv from "dotenv";

dotenv.config();

function required(name: string): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export const env = {
  mongodbUri: required("MONGODB_URI"),
  port: Number(process.env.PORT ?? 4000),
  authJwtSecret: required("AUTH_JWT_SECRET"),
  authPasswordPepper: required("AUTH_PASSWORD_PEPPER"),
  superadminUsername: required("SUPERADMIN_USERNAME"),
  superadminPasswordHash: required("SUPERADMIN_PASSWORD_HASH"),
  syncCron: process.env.SYNC_CRON ?? "0 3 * * *",
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? `http://localhost:${Number(process.env.PORT ?? 4000)}`,
  allowedOrigins: (process.env.ALLOWED_ORIGIN ?? "*")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
};
