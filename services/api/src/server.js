import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { startListener } from "./services/TronListenerService.js";
import { error, errorMeta, info } from "./utils/logger.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function bootstrap() {
  const dbStatus = await connectDatabase(env.mongodbUri);
  info("bootstrap", "database connected", { dbName: dbStatus.dbName });

  app.listen(env.port, async () => {
    info("bootstrap", "api server started", { port: env.port, url: `http://localhost:${env.port}` });

    if (env.tronListenerEnabled && !env.tronScannerEnabled && env.tronSharedContractAddress) {
      try {
        const status = await startListener(env.tronSharedContractAddress);
        info("bootstrap", "tron listener auto started", status);
      } catch (err) {
        error("bootstrap", "failed to auto-start tron listener", errorMeta(err));
      }
    }
  });
}

bootstrap().catch((err) => {
  error("bootstrap", "bootstrap failed", errorMeta(err));
  process.exit(1);
});
