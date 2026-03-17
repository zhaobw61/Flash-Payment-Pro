import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";

if (!getState().payments) {
  getState().payments = new Map();
}

if (!getState().paymentEventKeys) {
  getState().paymentEventKeys = new Set();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function listPayments(filters = {}, merchantId) {
  const items = [...getState().payments.values()].filter((item) => item.merchantId === merchantId);
  return items.filter((p) => {
    if (filters.projectId && p.projectId !== filters.projectId) return false;
    if (filters.txHash && p.txHash !== filters.txHash) return false;
    if (filters.status && p.status !== filters.status) return false;
    return true;
  });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPayment(paymentId) {
  return getState().payments.get(paymentId) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentByTxHash(txHash) {
  return [...getState().payments.values()].find((p) => p.txHash === txHash) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getLatestPaymentByOrderId(orderId) {
  return (
    [...getState().payments.values()]
      .filter((p) => p.orderId === orderId)
      .sort((a, b) => new Date(b.confirmedAt || b.createdAt).getTime() - new Date(a.confirmedAt || a.createdAt).getTime())[0] ||
    null
  );
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function createMockPayment(order) {
  const paymentId = newId("pay");
  const payment = {
    paymentId,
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
  getState().payments.set(paymentId, payment);
  return payment;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function upsertPaymentFromTronEvent(payload) {
  const eventKey = `${payload.txHash}:${payload.eventIndex ?? payload.eventName ?? "0"}`;
  if (getState().paymentEventKeys.has(eventKey)) {
    return null;
  }

  const existing = getPaymentByTxHash(payload.txHash);
  if (existing) {
    getState().paymentEventKeys.add(eventKey);
    return existing;
  }

  const paymentId = newId("pay");
  const payment = {
    paymentId,
    merchantId: payload.merchantId,
    orderId: payload.orderId,
    projectId: payload.projectId,
    txHash: payload.txHash,
    blockNumber: payload.blockNumber ?? 0,
    confirmations: payload.confirmations ?? 0,
    fee: payload.fee ?? "0",
    amount: payload.amount ?? "0",
    token: payload.token ?? "TRX",
    status: payload.status || "confirmed",
    createdAt: new Date().toISOString(),
    confirmedAt: new Date().toISOString(),
    rawEvent: payload.rawEvent || null,
  };

  getState().payments.set(paymentId, payment);
  getState().paymentEventKeys.add(eventKey);
  return payment;
}
