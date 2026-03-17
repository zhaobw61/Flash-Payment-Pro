import { ok, fail } from "../utils/response.js";
import { ensureProjectOwnership } from "../services/ProjectService.js";
import { deliverEvent, getConfig, listDeliveries, retryDelivery, saveConfig } from "../services/WebhookService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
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

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function patchWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await saveConfig(project.projectId, req.body || {}));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getWebhookConfig(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;

  const config = await getConfig(project.projectId);
  if (!config) return fail(res, 4001, "webhook not configured");
  return ok(res, { ...config, secret: config.secret ? "********" : "" });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getWebhookDeliveries(req, res) {
  const project = await checkOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, { items: await listDeliveries(project.projectId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postRetryWebhookDelivery(req, res) {
  const updated = await retryDelivery(req.params.deliveryId);
  if (!updated) return fail(res, 4002, "delivery not found");
  return ok(res, await deliverEvent(updated.deliveryId));
}
