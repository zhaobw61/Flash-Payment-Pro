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
