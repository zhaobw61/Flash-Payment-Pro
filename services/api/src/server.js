import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startWebhookDeliveryWorker } from "./services/WebhookService.js";
import { error, errorMeta, info } from "./utils/logger.js";

async function bootstrap() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  info("bootstrap", "database connected", { dbName: dbStatus.dbName });
  startWebhookDeliveryWorker();

  app.listen(env.port, async () => {
    info("bootstrap", "api server started", { port: env.port, url: `http://localhost:${env.port}` });
  });
}

bootstrap().catch((err) => {
  error("bootstrap", "bootstrap failed", errorMeta(err));
  process.exit(1);
});
