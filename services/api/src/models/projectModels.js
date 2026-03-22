import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

// 字段定义：项目文档结构。
const projectSchema = new Schema(
  {
    /** 项目唯一标识。 */
    projectId: { type: String, required: true },
    /** 所属商户ID。 */
    merchantId: { type: String, required: true },
    /** 项目名称。 */
    name: { type: String, required: true },
    /** 链名称（如 tron）。 */
    chain: { type: String, required: true },
    /** 网络名称（如 nile/sepolia/bsc-testnet）。 */
    network: { type: String, required: true },
    /** 合约类型（如 shared_payment）。 */
    contractType: { type: String, default: "shared_payment" },
    /** 项目模式（当前固定为 shared）。 */
    mode: { type: String, required: true },
    /** 项目状态（active/disabled）。 */
    status: { type: String, required: true },
    /** 项目级 Webhook 地址。 */
    webhookUrl: { type: String },
    /** 平台费率（字符串数值）。 */
    feeRate: { type: String },
    /** 品牌展示名称。 */
    brandName: { type: String },
    /** 商户联系邮箱。 */
    supportEmail: { type: String, default: "" },
    /** 商户 Telegram 联系方式。 */
    supportTelegram: { type: String, default: "" },
    /** 项目签名地址。 */
    signerAddress: { type: String, required: true },
    /** 项目收款地址。 */
    recipientAddress: { type: String, required: true },
    /** 绑定的合约地址。 */
    contractAddress: { type: String },
    /** 创建时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
projectSchema.index({ projectId: 1 }, { unique: true });
projectSchema.index({ merchantId: 1 });
projectSchema.index({ merchantId: 1, chain: 1, network: 1, status: 1 });

// 字段定义：凭证文档结构。
const credentialSchema = new Schema(
  {
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 凭证模式（当前固定为 shared）。 */
    mode: { type: String, required: true },
    /** 签名私钥（仅服务端保存）。 */
    signerPrivateKey: { type: String },
    /** 签名地址。 */
    signerAddress: { type: String },
    /** 项目 API Key。 */
    apiKey: { type: String },
    /** 项目 Secret。 */
    secret: { type: String },
    /** 凭证更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
credentialSchema.index({ projectId: 1 }, { unique: true });

// Mongoose Model：项目。
export const ProjectModel = createModel("Project", projectSchema, COLLECTIONS.projects);
// Mongoose Model：凭证。
export const CredentialModel = createModel("Credential", credentialSchema, COLLECTIONS.credentials);
