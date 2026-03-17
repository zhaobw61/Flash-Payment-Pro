import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startListener } from "./services/TronListenerService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function bootstrap() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  // eslint-disable-next-line no-console
  console.log(`[startup] database connected db=${dbStatus.dbName}`);

  app.listen(env.port, async () => {
    // eslint-disable-next-line no-console
    console.log(`API listening on http://localhost:${env.port}`);

    if (env.tronListenerEnabled && !env.tronScannerEnabled && env.tronSharedContractAddress) {
      try {
        const status = await startListener(env.tronSharedContractAddress);
        // eslint-disable-next-line no-console
        console.log("Tron listener started", status);
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error("Failed to auto-start Tron listener", error.message);
      }
    }
  });
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("bootstrap failed", error);
  process.exit(1);
});
