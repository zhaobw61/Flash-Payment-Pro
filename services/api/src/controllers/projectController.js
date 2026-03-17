import { ok, fail } from "../utils/response.js";
import {
  createProject,
  disableProject,
  ensureProjectOwnership,
  listProjects,
  updateProject,
  validateProjectMode,
} from "../services/ProjectService.js";
import * as CredentialService from "../services/CredentialService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function getOwnedProject(projectId, merchantId, res) {
  const owned = await ensureProjectOwnership(projectId, merchantId);
  if (owned === null) {
    fail(res, 2001, "project not found");
    return null;
  }
  if (owned === false) {
    fail(res, 2004, "project is not owned by current merchant");
    return null;
  }
  return owned;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postProject(req, res) {
  const merchant = req.merchant;
  const payload = req.body || {};

  if (!payload.name) return fail(res, 2001, "name is required");
  if (!validateProjectMode(merchant.tier, payload.mode || "shared")) {
    return fail(res, 2002, "merchant tier does not allow dedicated mode");
  }

  return ok(res, await createProject(payload, merchant));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getProjectList(req, res) {
  return ok(res, { items: await listProjects(req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getProjectDetail(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, project);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function patchProject(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await updateProject(project.projectId, req.body || {}));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postDisableProject(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await disableProject(project.projectId));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postCreateCredential(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await CredentialService.create(project.projectId, "merchant_admin"));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postRotateCredential(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await CredentialService.rotate(project.projectId, "merchant_admin"));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getCredentialStatus(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  const credential = await CredentialService.getStatus(project.projectId);
  if (!credential) return fail(res, 2003, "credential not found");
  return ok(res, credential);
}
