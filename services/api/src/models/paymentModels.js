import { COLLECTIONS } from "./collections.js";
import { BASE_SCHEMA_OPTIONS, Schema, createModel } from "./shared.js";

// 字段定义：订单文档结构。
const orderSchema = new Schema(
  {
    /** 订单唯一标识。 */
    orderId: { type: String, required: true },
    /** 所属商户ID。 */
    merchantId: { type: String, required: true },
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 链名称。 */
    chain: { type: String, required: true },
    /** 网络名称。 */
    network: { type: String, required: true },
    /** 商户侧订单号。 */
    merchantOrderNo: { type: String, required: true },
    /** 支付代币标识（空表示原生币）。 */
    token: { type: String },
    /** 代币合约地址。 */
    tokenAddress: { type: String, default: "" },
    /** 代币精度。 */
    tokenDecimals: { type: Number, required: true },
    /** 展示给用户的金额。 */
    displayAmount: { type: String, required: true },
    /** 业务金额（标准字符串）。 */
    amount: { type: String, required: true },
    /** 最小单位金额（如 sun）。 */
    amountSun: { type: String, required: true },
    /** 订单状态（pending/confirmed）。 */
    status: { type: String, required: true },
    /** 订单过期时间（ISO 字符串）。 */
    expiredAt: { type: String, default: null },
    /** 支付完成后跳转地址。 */
    redirect: { type: String, default: "" },
    /** 创建时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 更新时间（ISO 字符串）。 */
    updatedAt: { type: String, required: true },
  },
  BASE_SCHEMA_OPTIONS,
);
orderSchema.index({ orderId: 1 }, { unique: true });
orderSchema.index({ projectId: 1, chain: 1, network: 1, merchantOrderNo: 1 }, { unique: true });
orderSchema.index({ merchantId: 1, projectId: 1, chain: 1, network: 1 });

// 字段定义：支付链接文档结构。
const paymentLinkSchema = new Schema(
  {
    /** 支付链接唯一标识。 */
    paymentLinkId: { type: String, required: true },
    /** 所属商户ID。 */
    merchantId: { type: String, required: true },
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 链名称。 */
    chain: { type: String, required: true },
    /** 网络名称。 */
    network: { type: String, required: true },
    /** 链接名称。 */
    name: { type: String, required: true },
    /** 链接金额。 */
    amount: { type: String, required: true },
    /** 最小单位金额。 */
    amountSun: { type: String, required: true },
    /** 代币符号（空表示原生币）。 */
    token: { type: String, default: "" },
    /** 代币合约地址。 */
    tokenAddress: { type: String, default: "" },
    /** 代币精度。 */
    tokenDecimals: { type: Number, required: true },
    /** 支付模式（fixed）。 */
    mode: { type: String, default: "fixed" },
    /** 可用项目ID集合（用于可选链路支付场景）。 */
    projectIds: { type: [String], default: [] },
    /** 支付后跳转地址。 */
    redirect: { type: String, default: "" },
    /** 品牌名。 */
    brand: { type: String, default: "" },
    /** 页面语言。 */
    lang: { type: String, default: "zh" },
    /** 是否钱包内打开（布尔值）。 */
    inWallet: { type: Boolean, default: false },
    /** 收款地址。 */
    recipient: { type: String, required: true },
    /** 链接状态（active/disabled）。 */
    status: { type: String, required: true },
    /** 最终支付 URL。 */
    paymentUrl: { type: String, required: true },
    /** 固定金额收款入口 URL（可复用）。 */
    checkoutUrl: { type: String, default: "" },
    /** 创建时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 更新时间（ISO 字符串）。 */
    updatedAt: { type: String, default: "" },
  },
  BASE_SCHEMA_OPTIONS,
);
paymentLinkSchema.index({ paymentLinkId: 1 }, { unique: true });
paymentLinkSchema.index({ merchantId: 1, projectId: 1, chain: 1, network: 1 });

// 字段定义：支付记录文档结构。
const paymentSchema = new Schema(
  {
    /** 支付记录唯一ID。 */
    paymentId: { type: String, required: true },
    /** 事件幂等键（txHash:eventIndex）。 */
    eventKey: { type: String, required: true },
    /** 所属商户ID。 */
    merchantId: { type: String, required: true },
    /** 关联订单ID。 */
    orderId: { type: String, required: true },
    /** 商户订单号。 */
    merchantOrderNo: { type: String, default: "" },
    /** 所属项目ID。 */
    projectId: { type: String, required: true },
    /** 链名称。 */
    chain: { type: String, required: true },
    /** 网络名称。 */
    network: { type: String, required: true },
    /** 交易哈希。 */
    txHash: { type: String, required: true },
    /** 区块高度。 */
    blockNumber: { type: Number, required: true },
    /** 确认数。 */
    confirmations: { type: Number, required: true },
    /** 手续费金额。 */
    fee: { type: String, default: "0" },
    /** 支付金额。 */
    amount: { type: String, required: true },
    /** 支付代币（空表示原生币）。 */
    token: { type: String, default: "" },
    /** 代币合约地址。 */
    tokenAddress: { type: String, default: "" },
    /** 代币精度。 */
    tokenDecimals: { type: Number, required: true },
    /** 付款地址。 */
    payer: { type: String, default: "" },
    /** 付款地址小写索引键。 */
    payerKey: { type: String, default: "" },
    /** 收款地址。 */
    recipient: { type: String, default: "" },
    /** 支付状态。 */
    status: { type: String, required: true },
    /** 入库时间（ISO 字符串）。 */
    createdAt: { type: String, required: true },
    /** 确认时间（ISO 字符串）。 */
    confirmedAt: { type: String },
    /** 原始链上事件对象。 */
    rawEvent: { type: Schema.Types.Mixed, default: null },
  },
  BASE_SCHEMA_OPTIONS,
);
paymentSchema.index({ paymentId: 1 }, { unique: true });
paymentSchema.index({ eventKey: 1 }, { unique: true });
paymentSchema.index({ merchantId: 1, projectId: 1, chain: 1, network: 1, status: 1 });
paymentSchema.index({ payerKey: 1, createdAt: -1 });

// Mongoose Model：订单。
export const OrderModel = createModel("Order", orderSchema, COLLECTIONS.orders);
// Mongoose Model：支付链接。
export const PaymentLinkModel = createModel("PaymentLink", paymentLinkSchema, COLLECTIONS.paymentLinks);
// Mongoose Model：支付记录。
export const PaymentModel = createModel("Payment", paymentSchema, COLLECTIONS.payments);
