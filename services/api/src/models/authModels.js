import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

// 字段定义：商户文档结构。
const merchantSchema = new Schema(
  {
    /** 商户唯一标识。 */
    merchantId: { type: String, required: true },
    /** 商户钱包地址（原始输入）。 */
    walletAddress: { type: String, required: true },
    /** 钱包所属链（如 tron）。 */
    walletChain: { type: String, required: true },
    /** 链+地址归一化键，用于唯一索引。 */
    walletKey: { type: String, required: true },
    /** 商户等级（normal/vip）。 */
    tier: { type: String, required: true },
    /** 商户状态（active/disabled）。 */
    status: { type: String, required: true },
    /** 商户可创建项目上限（按商户单独配置）。 */
    projectLimit: { type: Number, required: true, default: 2 },
    /** 项目创建频控窗口起始毫秒时间戳。 */
    projectCreateRateWindowStartedAt: { type: Number, default: 0 },
    /** 当前频控窗口内项目创建次数。 */
    projectCreateRateCount: { type: Number, default: 0 },
    /** 记录创建时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 最近更新时间（ISO 字符串）。 */
    updatedAt: { type: String },
  },
  BASE_SCHEMA_OPTIONS,
);
merchantSchema.index({ walletKey: 1 }, { unique: true });
merchantSchema.index({ merchantId: 1 }, { unique: true });

// 字段定义：登录挑战文档结构。
const challengeSchema = new Schema(
  {
    /** 钱包地址。 */
    walletAddress: { type: String, required: true },
    /** 链标识。 */
    chain: { type: String, required: true },
    /** 网络标识。 */
    network: { type: String, required: true, default: "" },
    /** 挑战用途。 */
    purpose: { type: String, required: true, default: "login" },
    /** 待签名挑战消息文本。 */
    challenge: { type: String, required: true },
    /** 挑战创建时间（秒级时间戳）。 */
    createdAt: { type: Number, required: true },
    /** 挑战使用时间（秒级时间戳，0 表示未使用）。 */
    usedAt: { type: Number, default: 0 },
    /** 挑战过期时间（Date）。 */
    expiresAt: { type: Date, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
challengeSchema.index({ walletAddress: 1, chain: 1, network: 1, purpose: 1 }, { unique: true });

// Mongoose Model：商户。
export const MerchantModel = createModel("Merchant", merchantSchema, COLLECTIONS.merchants);
// Mongoose Model：挑战消息。
export const ChallengeModel = createModel("Challenge", challengeSchema, COLLECTIONS.challenges);
