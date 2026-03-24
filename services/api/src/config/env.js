import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiEnvPath = path.resolve(__dirname, "../../.env");
const explicitEnvPath = String(process.env.ENV_FILE || "").trim();

function resolveEnvPath() {
  if (explicitEnvPath) {
    return path.isAbsolute(explicitEnvPath) ? explicitEnvPath : path.resolve(process.cwd(), explicitEnvPath);
  }
  return apiEnvPath;
}

const resolvedEnvPath = resolveEnvPath();
dotenv.config({ path: resolvedEnvPath });

export const env = {
  // 当前加载的环境文件路径
  loadedEnvFile: resolvedEnvPath,

  // 日志级别（debug/info/warn/error）
  logLevel: process.env.LOG_LEVEL || "info",
  // API 服务监听端口
  port: Number(process.env.PORT || 3000),
  // 公开可访问的买家 Web 站点地址（用于返回完整 paymentUrl/checkoutUrl）
  // 示例：http://43.160.196.242:8080
  publicWebBaseUrl: String(process.env.PUBLIC_WEB_BASE_URL || "").trim(),
  // MongoDB 连接串
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/flash_payment",

  // Webhook delivery worker 轮询间隔（毫秒）
  webhookDeliveryWorkerIntervalMs: Number(process.env.WEBHOOK_DELIVERY_WORKER_INTERVAL_MS || 2000),
  // Webhook 单次 HTTP 投递超时（毫秒）
  webhookDeliveryTimeoutMs: Number(process.env.WEBHOOK_DELIVERY_TIMEOUT_MS || 15000),
  // Webhook 领取过期时间（毫秒）
  webhookDeliveryClaimStaleMs: Number(process.env.WEBHOOK_DELIVERY_CLAIM_STALE_MS || 35000),
  // Webhook worker 每轮最多处理任务数
  webhookDeliveryWorkerBatchSize: Number(process.env.WEBHOOK_DELIVERY_WORKER_BATCH_SIZE || 10),

  // 商户默认可创建项目上限（可在 merchants 表按商户覆盖）
  merchantDefaultProjectLimit: Number(process.env.MERCHANT_DEFAULT_PROJECT_LIMIT || 2),
  // 创建项目频控窗口（秒）
  merchantProjectCreateRateWindowSec: Number(process.env.MERCHANT_PROJECT_CREATE_RATE_WINDOW_SEC || 60),
  // 频控窗口内最多允许创建次数（按 merchantId）
  merchantProjectCreateRateMax: Number(process.env.MERCHANT_PROJECT_CREATE_RATE_MAX || 5),

  // 管理端 JWT 密钥（生产环境必须替换为高强度随机字符串）
  adminJwtSecret: process.env.ADMIN_JWT_SECRET || "flash-payment-admin-dev-secret",
  // 管理端 JWT 过期秒数（默认 2 小时）
  adminJwtExpiresSec: Number(process.env.ADMIN_JWT_EXPIRES_SEC || 7200),
  // 管理员注册接口密钥（用于限制注册接口调用来源）
  adminRegisterKey: process.env.ADMIN_REGISTER_KEY || "",
};
