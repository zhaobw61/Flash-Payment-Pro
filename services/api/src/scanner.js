import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startListener } from "./services/TronListenerService.js";
import { startWebhookDeliveryWorker } from "./services/WebhookService.js";
import { error, errorMeta, info } from "./utils/logger.js";

async function bootstrapScanner() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  info("scanner.bootstrap", "scanner database connected", { dbName: dbStatus.dbName });
  startWebhookDeliveryWorker();

  if (!env.tronSharedContractAddress) {
    throw new Error("TRON_SHARED_CONTRACT_ADDRESS is required for scanner");
  }

  const status = await startListener(env.tronSharedContractAddress);
  info("scanner.bootstrap", "tron scanner started", status);
}

bootstrapScanner().catch((err) => {
  error("scanner.bootstrap", "scanner bootstrap failed", errorMeta(err));
  process.exit(1);
});
