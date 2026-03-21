import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

// 字段定义：Webhook 配置文档结构。
const webhookSchema = new Schema(
  {
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 回调 URL。 */
    url: { type: String, default: "" },
    /** 回调签名密钥。 */
    secret: { type: String, default: "" },
    /** 是否启用回调。 */
    enabled: { type: Boolean, required: true },
    /** 配置更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
webhookSchema.index({ projectId: 1 }, { unique: true });

// 字段定义：Webhook 投递文档结构。
const webhookDeliverySchema = new Schema(
  {
    /** 投递任务唯一ID。 */
    deliveryId: { type: String, required: true },
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 事件类型。 */
    eventType: { type: String, required: true },
    /** 事件载荷内容。 */
    payload: { type: Schema.Types.Mixed, required: true },
    /** 当前尝试次数。 */
    attempt: { type: Number, required: true },
    /** 投递状态（pending/delivering/success/failed/retrying）。 */
    status: { type: String, required: true },
    /** HTTP 响应码。 */
    responseCode: { type: Number, default: null },
    /** 失败错误信息。 */
    errorMessage: { type: String },
    /** 创建时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 投递成功时间（ISO 字符串）。 */
    deliveredAt: { type: String },
    /** 投递失败时间（ISO 字符串）。 */
    failedAt: { type: String },
    /** 最近重试时间（ISO 字符串）。 */
    retriedAt: { type: String },
    /** 当前领取者标识。 */
    claimOwner: { type: String, default: "" },
    /** 当前领取时间（ISO 字符串）。 */
    claimedAt: { type: String },
    /** 当前领取过期时间。 */
    claimExpiresAt: { type: Date },
  },
  BASE_SCHEMA_OPTIONS,
);
webhookDeliverySchema.index({ deliveryId: 1 }, { unique: true });
webhookDeliverySchema.index({ projectId: 1, createdAt: -1 });
webhookDeliverySchema.index({ status: 1, claimExpiresAt: 1 });

// Mongoose Model：Webhook 配置。
export const WebhookModel = createModel("Webhook", webhookSchema, COLLECTIONS.webhooks);
// Mongoose Model：Webhook 投递记录。
export const WebhookDeliveryModel = createModel(
  "WebhookDelivery",
  webhookDeliverySchema,
  COLLECTIONS.webhookDeliveries,
);
