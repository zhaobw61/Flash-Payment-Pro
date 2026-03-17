import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";
import crypto from "crypto";

if (!getState().webhooks) {
  getState().webhooks = new Map();
}

if (!getState().webhookDeliveries) {
  getState().webhookDeliveries = new Map();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function saveConfig(projectId, payload) {
  const current = getState().webhooks.get(projectId) || {};
  const config = {
    projectId,
    url: payload.url || current.url || "",
    secret: payload.secret || current.secret || "",
    enabled: payload.enabled ?? current.enabled ?? true,
    updatedAt: new Date().toISOString(),
  };
  getState().webhooks.set(projectId, config);
  return config;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getConfig(projectId) {
  return getState().webhooks.get(projectId) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function listDeliveries(projectId) {
  return [...getState().webhookDeliveries.values()].filter((item) => item.projectId === projectId);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function pushDelivery(projectId, eventType, payload) {
  const deliveryId = newId("wh");
  const delivery = {
    deliveryId,
    projectId,
    eventType,
    payload,
    attempt: 1,
    status: "pending",
    responseCode: null,
    createdAt: new Date().toISOString(),
  };
  getState().webhookDeliveries.set(deliveryId, delivery);
  return delivery;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function markDeliverySuccess(deliveryId, responseCode = 200) {
  const old = getState().webhookDeliveries.get(deliveryId);
  if (!old) return null;
  const updated = {
    ...old,
    status: "success",
    responseCode,
    deliveredAt: new Date().toISOString(),
  };
  getState().webhookDeliveries.set(deliveryId, updated);
  return updated;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function markDeliveryFailed(deliveryId, responseCode = null, errorMessage = "delivery failed") {
  const old = getState().webhookDeliveries.get(deliveryId);
  if (!old) return null;
  const updated = {
    ...old,
    status: "failed",
    responseCode,
    errorMessage,
    failedAt: new Date().toISOString(),
  };
  getState().webhookDeliveries.set(deliveryId, updated);
  return updated;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function retryDelivery(deliveryId) {
  const old = getState().webhookDeliveries.get(deliveryId);
  if (!old) return null;
  const updated = {
    ...old,
    attempt: old.attempt + 1,
    status: "retrying",
    retriedAt: new Date().toISOString(),
  };
  getState().webhookDeliveries.set(deliveryId, updated);
  return updated;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function signPayload(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function deliverEvent(deliveryId) {
  const delivery = getState().webhookDeliveries.get(deliveryId);
  if (!delivery) throw new Error("delivery not found");

  const config = getConfig(delivery.projectId);
  if (!config?.enabled || !config.url) {
    throw new Error("webhook is not enabled");
  }

  const body = JSON.stringify({
    id: delivery.deliveryId,
    eventType: delivery.eventType,
    payload: delivery.payload,
    createdAt: delivery.createdAt,
  });

  const headers = {
    "content-type": "application/json",
    "x-flash-payment-event": delivery.eventType,
    "x-flash-payment-delivery-id": delivery.deliveryId,
  };

  if (config.secret) {
    headers["x-flash-payment-signature"] = signPayload(body, config.secret);
  }

  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers,
      body,
    });

    if (!response.ok) {
      const failed = markDeliveryFailed(deliveryId, response.status, `webhook responded ${response.status}`);
      return failed;
    }

    return markDeliverySuccess(deliveryId, response.status);
  } catch (error) {
    return markDeliveryFailed(deliveryId, null, error.message);
  }
}
