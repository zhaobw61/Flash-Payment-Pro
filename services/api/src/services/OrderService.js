import { OrderModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";

/**
 * 校验商户单号在项目内是否可用。
 * @param {string} projectId 项目ID。
 * @param {string} serialNo 商户单号。
 * @returns {Promise<boolean>}
 */
export async function validateSerialNo(projectId, serialNo) {
  const existing = await OrderModel.findOne({ projectId, merchantOrderNo: serialNo }, { _id: 1 }).lean().exec();
  return !existing;
}

/**
 * 创建订单。
 * @param {object} payload 订单参数。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object>}
 */
export async function createOrder(payload, merchantId) {
  const orderId = newId("ord");
  const now = new Date().toISOString();
  const token = String(payload.token || "").trim().toUpperCase();
  const tokenDecimals = Number(payload.tokenDecimals ?? 0);
  const order = {
    orderId,
    merchantId,
    projectId: payload.projectId,
    chain: payload.chain,
    network: payload.network,
    merchantOrderNo: payload.merchantOrderNo,
    token,
    tokenAddress: payload.tokenAddress || "",
    tokenDecimals: Number.isFinite(tokenDecimals) && tokenDecimals >= 0 ? tokenDecimals : 0,
    displayAmount: payload.amount,
    amount: payload.amount,
    amountSun: payload.amountSun,
    status: "pending",
    expiredAt: payload.expiredAt || null,
    redirect: payload.redirect || "",
    createdAt: now,
    updatedAt: now,
  };
  await OrderModel.create(order);
  return order;
}

/**
 * 查询订单列表。
 * @param {string} projectId 项目ID（可选）。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listOrders(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();
  if (filters.projectId) query.projectId = filters.projectId;
  if (filters.status) query.status = filters.status;

  const merchantOrderNo = String(filters.merchantOrderNo || "").trim();
  if (merchantOrderNo) {
    query.merchantOrderNo = { $regex: merchantOrderNo, $options: "i" };
  }

  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    OrderModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    OrderModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
}

/**
 * 按订单ID查询订单详情。
 * @param {string} orderId 订单ID。
 * @returns {Promise<object|null>}
 */
export async function getOrder(orderId) {
  return OrderModel.findOne({ orderId }).lean().exec();
}

/**
 * 按项目ID+商户单号+商户ID查询订单。
 * @param {string} projectId 项目ID。
 * @param {string} merchantOrderNo 商户单号。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object|null>}
 */
export async function getOrderByMerchantSerialNo(projectId, merchantOrderNo, merchantId) {
  return OrderModel.findOne({ projectId, merchantOrderNo, merchantId }).lean().exec();
}

/**
 * 在监听场景按项目ID与商户单号查询订单。
 * @param {string} projectId 项目ID。
 * @param {string} serialNo 商户单号。
 * @returns {Promise<object|null>}
 */
export async function findOrderByProjectAndSerialNo(projectId, serialNo) {
  return OrderModel.findOne({ projectId, merchantOrderNo: serialNo }).lean().exec();
}

/**
 * 将订单状态标记为已确认。
 * @param {string} orderId 订单ID。
 * @returns {Promise<object|null>}
 */
export async function markOrderConfirmed(orderId) {
  const updatedAt = new Date().toISOString();
  await OrderModel.updateOne({ orderId }, { $set: { status: "confirmed", updatedAt } }).exec();
  return getOrder(orderId);
}
