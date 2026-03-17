import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startListener } from "./services/TronListenerService.js";

async function bootstrapScanner() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  // eslint-disable-next-line no-console
  console.log(`[startup] scanner database connected db=${dbStatus.dbName}`);

  if (!env.tronSharedContractAddress) {
    throw new Error("TRON_SHARED_CONTRACT_ADDRESS is required for scanner");
  }

  const status = await startListener(env.tronSharedContractAddress);
  // eslint-disable-next-line no-console
  console.log("Tron scanner started", status);
}

bootstrapScanner().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("scanner bootstrap failed", error);
  process.exit(1);
});
