import { ok, fail } from "../utils/response.js";
import { ensureProjectOwnership } from "../services/ProjectService.js";
import {
  deliverEvent,
  getConfig,
  getDeliveryById,
  listDeliveries,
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

export async function postWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

export async function patchWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

export async function getWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;

  const config = await getConfig(project.projectId);
  if (!config) return fail(res, 4001, "webhook not configured");
  return ok(res, { ...config, secret: config.secret ? "********" : "" });
}

export async function getWebhookDeliveries(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, { items: await listDeliveries(project.projectId) });
}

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

