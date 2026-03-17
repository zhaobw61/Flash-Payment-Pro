import { PaymentModel } from "../models/index.js";
import { newId } from "../utils/id.js";

/**
 * 查询支付记录列表。
 * @param {object} filters 过滤条件。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listPayments(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.projectId) query.projectId = filters.projectId;
  if (filters.txHash) query.txHash = filters.txHash;
  if (filters.status) query.status = filters.status;
  return PaymentModel.find(query).sort({ createdAt: -1 }).lean().exec();
}

/**
 * 按支付ID查询支付记录。
 * @param {string} paymentId 支付ID。
 * @returns {Promise<object|null>}
 */
export async function getPayment(paymentId) {
  return PaymentModel.findOne({ paymentId }).lean().exec();
}

/**
 * 按交易哈希查询支付记录。
 * @param {string} txHash 交易哈希。
 * @returns {Promise<object|null>}
 */
export async function getPaymentByTxHash(txHash) {
  return PaymentModel.findOne({ txHash }).lean().exec();
}

/**
 * 查询订单最新支付记录。
 * @param {string} orderId 订单ID。
 * @returns {Promise<object|null>}
 */
export async function getLatestPaymentByOrderId(orderId) {
  return PaymentModel.findOne({ orderId }).sort({ confirmedAt: -1, createdAt: -1 }).lean().exec();
}

/**
 * 创建模拟支付记录。
 * @param {object} order 订单对象。
 * @returns {Promise<object>}
 */
export async function createMockPayment(order) {
  const paymentId = newId("pay");
  const payment = {
    paymentId,
    eventKey: `${newId("evt")}:0`,
    merchantId: order.merchantId,
    orderId: order.orderId,
    projectId: order.projectId,
    txHash: `0x${newId("tx").replace("tx_", "")}`,
    blockNumber: 0,
    confirmations: 12,
    fee: "0",
    amount: order.amount,
    token: order.token,
    status: "confirmed",
    createdAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    rawEvent: null,
  };
  await PaymentModel.create(payment);
  return payment;
}

/**
 * 根据链上事件幂等写入支付记录。
 * @param {object} payload 链上事件映射参数。
 * @returns {Promise<object|null>}
 */
export async function upsertPaymentFromTronEvent(payload) {
  const txHash = String(payload.txHash || "");
  const eventIndexRaw = payload.eventIndex ?? 0;
  const eventIndex = Number(eventIndexRaw);
  const normalizedEventIndex = Number.isFinite(eventIndex) ? eventIndex : 0;
  const eventKey = `${txHash}:${normalizedEventIndex}`;

  if (!txHash) return null;

  const payment = {
    paymentId: newId("pay"),
    eventKey,
    merchantId: payload.merchantId,
    orderId: payload.orderId,
    projectId: payload.projectId,
    txHash,
    blockNumber: payload.blockNumber ?? 0,
    confirmations: payload.confirmations ?? 0,
    fee: payload.fee ?? "0",
    amount: payload.amount ?? "0",
    token: payload.token ?? "",
    status: payload.status || "confirmed",
    createdAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    rawEvent: payload.rawEvent || null,
  };

  try {
    await PaymentModel.create(payment);
    return payment;
  } catch (error) {
    if (error?.code === 11000) {
      return null;
    }
    throw error;
  }
}
