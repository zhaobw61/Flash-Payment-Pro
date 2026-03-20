import { PaymentModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";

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
  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    PaymentModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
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
 * 查询订单最新支付记录。
 * @param {string} orderId 订单ID。
 * @returns {Promise<object|null>}
 */
export async function getLatestPaymentByOrderId(orderId) {
  return PaymentModel.findOne({ orderId }).sort({ confirmedAt: -1, createdAt: -1 }).lean().exec();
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
