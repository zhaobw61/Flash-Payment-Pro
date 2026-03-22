import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startConfiguredScannerTasks } from "./services/ScannerRegistryService.js";
import { startWebhookDeliveryWorker } from "./services/WebhookService.js";
import { error, errorMeta, info } from "./utils/logger.js";

async function bootstrapScanner() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  info("scanner.bootstrap", "scanner database connected", { dbName: dbStatus.dbName });
  startWebhookDeliveryWorker();
  const result = await startConfiguredScannerTasks();
  info("scanner.bootstrap", "scanner tasks started", result);
}

bootstrapScanner().catch((err) => {
  error("scanner.bootstrap", "scanner bootstrap failed", errorMeta(err));
  process.exit(1);
});
