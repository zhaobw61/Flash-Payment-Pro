import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function validateSerialNo(projectId, serialNo) {
  // 步骤1：遍历订单集合，检查同项目下是否已存在相同 merchantOrderNo。
  // 步骤2：未命中则返回 true，表示该单号可用。
  return ![...getState().orders.values()].some(
    (item) => item.projectId === projectId && item.merchantOrderNo === serialNo,
  );
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function createOrder(payload, merchantId) {
  // 步骤1：生成平台订单号。
  const orderId = newId("ord");

  // 步骤2：组装订单对象，默认状态为 pending。
  const order = {
    orderId,
    merchantId,
    projectId: payload.projectId,
    merchantOrderNo: payload.merchantOrderNo,
    token: payload.token || "TRX",
    displayAmount: payload.amount,
    amount: payload.amount,
    amountSun: payload.amountSun,
    status: "pending",
    expiredAt: payload.expiredAt || null,
    redirect: payload.redirect || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // 步骤3：写入订单存储并返回。
  getState().orders.set(orderId, order);
  return order;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function listOrders(projectId, merchantId) {
  // 步骤1：先按 merchantId 做数据隔离。
  const items = [...getState().orders.values()].filter((item) => item.merchantId === merchantId);

  // 步骤2：若未指定项目，直接返回商户全部订单。
  if (!projectId) return items;

  // 步骤3：指定项目时再按 projectId 二次筛选。
  return items.filter((item) => item.projectId === projectId);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrder(orderId) {
  // 步骤1：按平台订单号读取订单，不存在返回 null。
  return getState().orders.get(orderId) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrderByMerchantSerialNo(projectId, merchantOrderNo, merchantId) {
  // 步骤1：在当前商户范围内，用 projectId + merchantOrderNo 查单。
  // 步骤2：命中返回订单，未命中返回 null。
  return (
    [...getState().orders.values()].find(
      (item) =>
        item.merchantId === merchantId &&
        item.projectId === projectId &&
        item.merchantOrderNo === merchantOrderNo,
    ) || null
  );
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function findOrderByProjectAndSerialNo(projectId, serialNo) {
  // 步骤1：监听器场景下，通过 projectId + serialNo 回查订单。
  // 步骤2：命中返回订单，未命中返回 null。
  return (
    [...getState().orders.values()].find(
      (item) => item.projectId === projectId && item.merchantOrderNo === serialNo,
    ) || null
  );
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function markOrderConfirmed(orderId) {
  // 步骤1：读取订单，若不存在直接返回 null。
  const order = getOrder(orderId);
  if (!order) return null;

  // 步骤2：将状态从 pending 流转到 confirmed，并刷新更新时间。
  const updated = { ...order, status: "confirmed", updatedAt: new Date().toISOString() };

  // 步骤3：写回存储并返回更新后的订单。
  getState().orders.set(orderId, updated);
  return updated;
}
