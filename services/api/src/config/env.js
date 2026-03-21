import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiEnvPath = path.resolve(__dirname, "../../.env");

dotenv.config({ path: apiEnvPath });

export const env = {
  // 日志级别（debug/info/warn/error）
  logLevel: process.env.LOG_LEVEL || "info",
  // API 服务监听端口
  port: Number(process.env.PORT || 3000),
  // MongoDB 连接串
  mongodbUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/flash_payment",

  // TronGrid API Key（可选）
  tronApiKey: process.env.TRON_API_KEY || "",
  // TRON 节点地址
  tronFullHost: process.env.TRON_FULL_HOST || "https://nile.trongrid.io",
  // 服务端交易签名私钥（用于链上写操作）
  tronPrivateKey: process.env.TRON_PRIVATE_KEY || "",
  // 支付链接签名私钥（未配置时回退到 tronPrivateKey）
  tronSignerPrivateKey: process.env.TRON_SIGNER_PRIVATE_KEY || process.env.TRON_PRIVATE_KEY || "",

  // 共享支付合约地址
  tronSharedContractAddress: process.env.TRON_SHARED_CONTRACT_ADDRESS || "",

  // 是否启用事件监听模式
  tronListenerEnabled: process.env.TRON_LISTENER_ENABLED === "true",
  // 监听确认块数量
  tronListenerConfirmations: Number(process.env.TRON_LISTENER_CONFIRMATIONS || 1),
  // 监听起始时间戳（毫秒，0 表示从当前开始）
  tronListenerFromTimestamp: Number(process.env.TRON_LISTENER_FROM_TIMESTAMP || 0),

  // 是否启用链上扫描模式
  tronScannerEnabled: process.env.TRON_SCANNER_ENABLED === "true",
  // 扫描轮询间隔（毫秒）
  tronScannerIntervalMs: Number(process.env.TRON_SCANNER_INTERVAL_MS || 3000),
  // 每次扫描区块数量
  tronScannerBatchBlocks: Number(process.env.TRON_SCANNER_BATCH_BLOCKS || 200),
  // 每轮 tick 最多连续处理的批次数（用于停机后快速补块）
  tronScannerMaxBatchesPerTick: Number(process.env.TRON_SCANNER_MAX_BATCHES_PER_TICK || 20),
  // 扫描起始区块（0 表示自动从最新确认块附近开始）
  tronScannerStartBlock: Number(process.env.TRON_SCANNER_START_BLOCK || 0),
  // 扫描游标文件路径（为空则使用默认路径）
  tronScannerCursorFile: process.env.TRON_SCANNER_CURSOR_FILE || "",
  // 扫描锁文件路径（为空则使用默认路径）
  tronScannerLockFile: process.env.TRON_SCANNER_LOCK_FILE || "",
  // 扫描锁过期时间（毫秒）
  tronScannerLockStaleMs: Number(process.env.TRON_SCANNER_LOCK_STALE_MS || 15000),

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
