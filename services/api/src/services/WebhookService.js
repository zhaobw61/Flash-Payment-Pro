import crypto from "crypto";
import { env } from "../config/env.js";
import { WebhookDeliveryModel, WebhookModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { error, errorMeta, info, warn } from "../utils/logger.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";

const DELIVERY_TIMEOUT_MS = Math.max(1_000, Number(env.webhookDeliveryTimeoutMs || 15_000));
const DELIVERY_CLAIM_STALE_MS = Math.max(
  Number(env.webhookDeliveryClaimStaleMs || 35_000),
  DELIVERY_TIMEOUT_MS + 5_000,
);
const DELIVERY_WORKER_ID = `pid-${process.pid}-${Date.now()}`;
const DELIVERY_WORKER_INTERVAL_MS = Math.max(1_000, Number(env.webhookDeliveryWorkerIntervalMs || 5_000));
const DELIVERY_WORKER_BATCH_SIZE = Math.max(1, Number(env.webhookDeliveryWorkerBatchSize || 10));
const workerState = {
  running: false,
  ticking: false,
  timer: null,
};

/**
 * 创建或更新项目 Webhook 配置。
 * @param {string} projectId 项目ID。
 * @param {object} payload Webhook配置参数。
 * @returns {Promise<object>}
 */
export async function saveConfig(projectId, payload) {
  const current = await WebhookModel.findOne({ projectId }).lean().exec();
  const config = {
    projectId,
    url: payload.url || current?.url || "",
    secret: payload.secret || current?.secret || "",
    enabled: payload.enabled ?? current?.enabled ?? true,
    updatedAt: new Date().toISOString(),
  };
  await WebhookModel.updateOne({ projectId }, { $set: config }, { upsert: true }).exec();
  return config;
}

/**
 * 查询项目 Webhook 配置。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function getConfig(projectId) {
  return WebhookModel.findOne({ projectId }).lean().exec();
}

/**
 * 查询项目 Webhook 投递记录。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object[]>}
 */
export async function listDeliveries(projectId, filters = {}) {
  const query = { projectId };
  if (filters.status) query.status = filters.status;
  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    WebhookDeliveryModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    WebhookDeliveryModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
}

/**
 * 按投递ID查询投递记录。
 * @param {string} deliveryId 投递ID。
 * @returns {Promise<object|null>}
 */
export async function getDeliveryById(deliveryId) {
  return WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
}

/**
 * 创建待投递 Webhook 任务。
 * @param {string} projectId 项目ID。
 * @param {string} eventType 事件类型。
 * @param {object} payload 事件载荷。
 * @returns {Promise<object>}
 */
export async function pushDelivery(projectId, eventType, payload) {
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
    claimOwner: "",
  };
  await WebhookDeliveryModel.create(delivery);
  return delivery;
}

/**
 * 将投递任务标记为成功。
 * @param {string} deliveryId 投递ID。
 * @param {number} [responseCode=200] HTTP响应码。
 * @returns {Promise<object|null>}
 */
export async function markDeliverySuccess(deliveryId, responseCode = 200) {
  const deliveredAt = new Date().toISOString();
  await WebhookDeliveryModel.updateOne(
    { deliveryId },
    {
      $set: {
        status: "success",
        responseCode,
        deliveredAt,
        errorMessage: "",
        claimOwner: "",
        claimedAt: "",
        claimExpiresAt: null,
      },
    },
  );
  return WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
}

/**
 * 将投递任务标记为失败。
 * @param {string} deliveryId 投递ID。
 * @param {number|null} [responseCode=null] HTTP响应码。
 * @param {string} [errorMessage="delivery failed"] 错误信息。
 * @returns {Promise<object|null>}
 */
export async function markDeliveryFailed(deliveryId, responseCode = null, errorMessage = "delivery failed") {
  const failedAt = new Date().toISOString();
  await WebhookDeliveryModel.updateOne(
    { deliveryId },
    {
      $set: {
        status: "failed",
        responseCode,
        errorMessage,
        failedAt,
        claimOwner: "",
        claimedAt: "",
        claimExpiresAt: null,
      },
    },
  );
  return WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
}

/**
 * 标记任务重试并递增尝试次数。
 * @param {string} deliveryId 投递ID。
 * @returns {Promise<object|null>}
 */
export async function retryDelivery(deliveryId) {
  const old = await WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
  if (!old) return null;
  await WebhookDeliveryModel.updateOne(
    { deliveryId },
    {
      $set: {
        attempt: (old.attempt || 0) + 1,
        status: "retrying",
        retriedAt: new Date().toISOString(),
        claimOwner: "",
        claimedAt: "",
        claimExpiresAt: null,
      },
    },
  );
  return WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
}

async function claimDelivery(deliveryId) {
  const now = new Date();
  const claimExpiresAt = new Date(now.getTime() + DELIVERY_CLAIM_STALE_MS);
  return WebhookDeliveryModel.findOneAndUpdate(
    {
      deliveryId,
      $or: [
        { status: { $in: ["pending", "retrying"] } },
        { status: "delivering", claimExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "delivering",
        claimOwner: DELIVERY_WORKER_ID,
        claimedAt: now.toISOString(),
        claimExpiresAt,
      },
    },
    { new: true, lean: true },
  ).exec();
}

async function claimNextDelivery() {
  const now = new Date();
  const claimExpiresAt = new Date(now.getTime() + DELIVERY_CLAIM_STALE_MS);
  return WebhookDeliveryModel.findOneAndUpdate(
    {
      $or: [
        { status: { $in: ["pending", "retrying"] } },
        { status: "delivering", claimExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "delivering",
        claimOwner: DELIVERY_WORKER_ID,
        claimedAt: now.toISOString(),
        claimExpiresAt,
      },
    },
    {
      sort: { createdAt: 1 },
      new: true,
      lean: true,
    },
  ).exec();
}

/**
 * 计算 Webhook 负载签名。
 * @param {string} payload 待签名文本。
 * @param {string} secret 签名密钥。
 * @returns {string}
 */
export function signPayload(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

async function performDelivery(delivery) {
  const deliveryId = delivery.deliveryId;
  const config = await getConfig(delivery.projectId);
  if (!config?.enabled || !config.url) {
    warn("webhook.deliver", "webhook is disabled or url missing", {
      deliveryId,
      projectId: delivery.projectId,
    });
    return markDeliveryFailed(deliveryId, null, "webhook is not enabled");
  }

  info("webhook.deliver", "start delivery", {
    deliveryId,
    projectId: delivery.projectId,
    eventType: delivery.eventType,
    url: config.url,
    attempt: delivery.attempt,
  });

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
    const timestamp = String(Date.now());
    const canonical = `${timestamp}.${body}`;
    // 使用 timestamp + body 验签，减少重放风险。
    headers["x-flash-payment-signature"] = signPayload(canonical, config.secret);
    headers["x-flash-payment-timestamp"] = timestamp;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers,
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      warn("webhook.deliver", "delivery failed with non-2xx", {
        deliveryId,
        projectId: delivery.projectId,
        responseCode: response.status,
      });
      return markDeliveryFailed(deliveryId, response.status, `webhook responded ${response.status}`);
    }

    info("webhook.deliver", "delivery success", {
      deliveryId,
      projectId: delivery.projectId,
      responseCode: response.status,
    });
    return markDeliverySuccess(deliveryId, response.status);
  } catch (err) {
    const message =
      err?.name === "AbortError" ? `webhook timeout after ${DELIVERY_TIMEOUT_MS}ms` : err?.message || "delivery failed";
    error(
      "webhook.deliver",
      "delivery exception",
      errorMeta(err, { deliveryId, projectId: delivery.projectId, timeoutMs: DELIVERY_TIMEOUT_MS }),
    );
    return markDeliveryFailed(deliveryId, null, message);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * 实际执行 Webhook HTTP 投递。
 * @param {string} deliveryId 投递ID。
 * @returns {Promise<object|null>}
 */
export async function deliverEvent(deliveryId) {
  const delivery = await claimDelivery(deliveryId);
  if (!delivery) {
    const current = await WebhookDeliveryModel.findOne({ deliveryId }).lean().exec();
    if (!current) throw new Error("delivery not found");
    return current;
  }
  return performDelivery(delivery);
}

async function runDeliveryWorkerTick() {
  if (workerState.ticking) return;
  workerState.ticking = true;
  try {
    for (let index = 0; index < DELIVERY_WORKER_BATCH_SIZE; index += 1) {
      const delivery = await claimNextDelivery();
      if (!delivery) break;
      try {
        await performDelivery(delivery);
      } catch (err) {
        error("webhook.worker", "delivery worker failed", {
          deliveryId: delivery.deliveryId,
          ...errorMeta(err),
        });
      }
    }
  } finally {
    workerState.ticking = false;
  }
}

function scheduleNextWorkerTick(delayMs = DELIVERY_WORKER_INTERVAL_MS) {
  if (!workerState.running) return;
  clearTimeout(workerState.timer);
  workerState.timer = setTimeout(() => {
    runDeliveryWorkerTick()
      .catch((err) => {
        error("webhook.worker", "delivery worker tick failed", errorMeta(err));
      })
      .finally(() => {
        scheduleNextWorkerTick();
      });
  }, delayMs);
}

/**
 * 异步触发 Webhook 投递，不阻塞主业务链路。
 * @param {string} deliveryId 投递ID。
 * @returns {void}
 */
export function triggerDeliveryAsync(deliveryId) {
  const normalizedId = String(deliveryId || "").trim();
  if (!normalizedId) return;
  setTimeout(() => {
    deliverEvent(normalizedId).catch((err) => {
      error("webhook.deliver", "async delivery exception", errorMeta(err, { deliveryId: normalizedId }));
    });
  }, 0);
}

/**
 * startWebhookDeliveryWorker 接口函数。
 * @returns {any}
 */
export function startWebhookDeliveryWorker() {
  if (workerState.running) return;
  workerState.running = true;
  info("webhook.worker", "delivery worker started", {
    intervalMs: DELIVERY_WORKER_INTERVAL_MS,
    batchSize: DELIVERY_WORKER_BATCH_SIZE,
    timeoutMs: DELIVERY_TIMEOUT_MS,
    claimStaleMs: DELIVERY_CLAIM_STALE_MS,
    workerId: DELIVERY_WORKER_ID,
  });
  scheduleNextWorkerTick(0);
}

/**
 * stopWebhookDeliveryWorker 接口函数。
 * @returns {any}
 */
export function stopWebhookDeliveryWorker() {
  workerState.running = false;
  clearTimeout(workerState.timer);
  workerState.timer = null;
}

