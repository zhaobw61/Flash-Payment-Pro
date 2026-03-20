import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

// 字段定义：扫描游标文档结构。
const scannerCursorSchema = new Schema(
  {
    /** 扫块任务唯一键（链+网络+合约）。 */
    key: { type: String, required: true },
    /** 链标识。 */
    chain: { type: String, required: true },
    /** 网络标识。 */
    network: { type: String, required: true },
    /** 合约地址。 */
    contractAddress: { type: String, required: true },
    /** 已扫描到的最新区块高度。 */
    lastScannedBlock: { type: Number, required: true },
    /** 游标更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
scannerCursorSchema.index({ key: 1 }, { unique: true });

// 字段定义：扫描锁文档结构。
const scannerLockSchema = new Schema(
  {
    /** 锁唯一键（链+网络+合约）。 */
    key: { type: String, required: true },
    /** 持锁者标识。 */
    owner: { type: String, required: true },
    /** 持锁进程 PID。 */
    pid: { type: Number, required: true },
    /** 当前锁对应合约地址。 */
    contractAddress: { type: String, required: true },
    /** 锁过期时间。 */
    expiresAt: { type: Date, required: true },
    /** 锁更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
scannerLockSchema.index({ key: 1 }, { unique: true });
scannerLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Mongoose Model：扫描游标。
export const ScannerCursorModel = createModel("ScannerCursor", scannerCursorSchema, COLLECTIONS.scannerCursors);
// Mongoose Model：扫描锁。
export const ScannerLockModel = createModel("ScannerLock", scannerLockSchema, COLLECTIONS.scannerLocks);

// 字段定义：扫块批次审计记录结构。
const scannerBatchSchema = new Schema(
  {
    /** 扫块任务唯一键（链+网络+合约）。 */
    key: { type: String, required: true },
    /** 链标识。 */
    chain: { type: String, required: true },
    /** 网络标识。 */
    network: { type: String, required: true },
    /** 合约地址。 */
    contractAddress: { type: String, required: true },
    /** 记录类型：batch/lifecycle。 */
    recordType: { type: String, required: true },
    /** 生命周期动作：start/stop（recordType=lifecycle 时使用）。 */
    lifecycleAction: { type: String, default: "" },
    /** 扫描起始区块。 */
    fromBlock: { type: Number, default: 0 },
    /** 扫描结束区块。 */
    toBlock: { type: Number, default: 0 },
    /** 本轮最新可确认区块高度。 */
    latestConfirmedBlock: { type: Number, default: 0 },
    /** 批次状态：success/failed/info。 */
    status: { type: String, required: true },
    /** 本批抓取事件数。 */
    eventsFetched: { type: Number, default: 0 },
    /** 本批解析出的业务事件数。 */
    eventsParsed: { type: Number, default: 0 },
    /** 匹配到订单的事件数。 */
    businessMatched: { type: Number, default: 0 },
    /** 新增支付记录数。 */
    paymentsInserted: { type: Number, default: 0 },
    /** 推进订单 confirmed 数。 */
    ordersConfirmed: { type: Number, default: 0 },
    /** 新增或更新提现记录数。 */
    withdrawalsRecorded: { type: Number, default: 0 },
    /** 因幂等被跳过的事件数。 */
    idempotentSkipped: { type: Number, default: 0 },
    /** 是否包含业务数据（匹配订单）。 */
    hasBusinessData: { type: Boolean, default: false },
    /** 示例 serialNo（最多保留少量，便于审计）。 */
    serialNos: { type: [String], default: [] },
    /** 示例 txHash（最多保留少量，便于审计）。 */
    txHashes: { type: [String], default: [] },
    /** 错误信息。 */
    errorMessage: { type: String, default: "" },
    /** 开始时间（ISO）。 */
    startedAt: { type: String, required: true },
    /** 结束时间（ISO）。 */
    endedAt: { type: String, required: true },
    /** 批次耗时（毫秒）。 */
    durationMs: { type: Number, default: 0 },
    /** 创建时间（ISO）。 */
    createdAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
scannerBatchSchema.index({ key: 1, createdAt: -1 });
scannerBatchSchema.index({ chain: 1, network: 1, contractAddress: 1, fromBlock: 1, toBlock: 1 });

// Mongoose Model：扫块批次审计。
export const ScannerBatchModel = createModel("ScannerBatch", scannerBatchSchema, COLLECTIONS.scannerBatches);
