import { ok, fail } from "../utils/response.js";
import { ensureProjectOwnership } from "../services/ProjectService.js";
import {
  deliverEvent,
  getConfig,
  getDeliveryById,
  listDeliveries,
  pushDelivery,
  retryDelivery,
  saveConfig,
} from "../services/WebhookService.js";

async function checkOwnedProject(projectId, merchantId, res) {
  const project = await ensureProjectOwnership(projectId, merchantId);
  if (project === null) {
    fail(res, 2001, "project not found");
    return null;
  }
  if (project === false) {
    fail(res, 2004, "project is not owned by current merchant");
    return null;
  }
  return project;
}

/**
 * postWebhookConfig 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

/**
 * patchWebhookConfig 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

/**
 * getWebhookConfig 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;

  const config = await getConfig(project.projectId);
  if (!config) return fail(res, 4001, "webhook not configured");
  return ok(res, { ...config, secret: config.secret ? "********" : "" });
}

/**
 * getWebhookDeliveries 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getWebhookDeliveries(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await listDeliveries(project.projectId, req.query || {}));
}

/**
 * postRetryWebhookDelivery 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postRetryWebhookDelivery(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;

  const delivery = await getDeliveryById(req.params.deliveryId);
  if (!delivery || delivery.projectId !== project.projectId) {
    return fail(res, 4002, "delivery not found");
  }

  const updated = await retryDelivery(req.params.deliveryId);
  if (!updated) return fail(res, 4002, "delivery not found");
  return ok(res, await deliverEvent(updated.deliveryId));
}

/**
 * postTestWebhookDelivery 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postTestWebhookDelivery(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;

  const config = await getConfig(project.projectId);
  if (!config?.url) return fail(res, 4001, "webhook not configured");
  if (!config.enabled) return fail(res, 4001, "webhook is disabled");

  const delivery = await pushDelivery(project.projectId, "webhook.test", {
    projectId: project.projectId,
    projectName: project.name,
    source: "merchant.console",
    sentAt: new Date().toISOString(),
  });
  return ok(res, await deliverEvent(delivery.deliveryId));
}


