import cron from "node-cron";
import { connectDb } from "./config/db.js";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { runPendingSyncJobs } from "./services/syncService.js";

async function main() {
  await connectDb();

  cron.schedule(env.syncCron, async () => {
    try {
      await runPendingSyncJobs();
    } catch (error) {
      console.error("Cron sync failed", error);
    }
  });

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`VG-CardDir backend listening on ${env.port}`);
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
