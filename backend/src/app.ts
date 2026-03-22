import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { paths } from "./config/paths.js";
import { authRouter } from "./routes/auth.js";
import { cardsRouter } from "./routes/cards.js";
import { decksRouter } from "./routes/decks.js";
import { healthRouter } from "./routes/health.js";
import { inventoryRouter } from "./routes/inventory.js";
import { rentalsRouter } from "./routes/rentals.js";
import { syncRouter } from "./routes/sync.js";

export function createApp() {
  const app = express();
  const allowAllOrigins = env.allowedOrigins.includes("*");

  app.use(
    cors({
      origin(origin, callback) {
        if (allowAllOrigins || !origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        callback(new Error(`Origin ${origin} is not allowed by CORS.`));
      },
    }),
  );
  app.use(express.json());
  app.use("/media/card-images", express.static(paths.cardImageDir));

  app.use("/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/inventory", inventoryRouter);
  app.use("/api/cards", cardsRouter);
  app.use("/api/decks", decksRouter);
  app.use("/api/rentals", rentalsRouter);
  app.use("/api/sync", syncRouter);

  return app;
}
