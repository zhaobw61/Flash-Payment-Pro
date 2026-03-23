import { ok, fail } from "../utils/response.js";
import {
  createProject,
  disableProject,
  enableProject,
  ensureProjectOwnership,
  isSupportedProjectMode,
  listProjects,
  updateProject,
} from "../services/ProjectService.js";
import * as CredentialService from "../services/CredentialService.js";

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

/**
 * postProject 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postProject(req, res) {
  const merchant = req.merchant;
  const payload = req.body || {};

  if (!payload.name) return fail(res, 2001, "name is required");
  if (!isSupportedProjectMode(payload.mode)) {
    return fail(res, 2002, "only shared mode is supported");
  }

  try {
    return ok(res, await createProject(payload, merchant));
  } catch (error) {
    if (Number(error?.code) === 5002) {
      return fail(res, 5002, error.message || "default chain network is not configured");
    }
    if (Number(error?.code) === 5003) {
      return fail(res, 5003, error.message || "shared payment contract is not configured");
    }
    if (Number(error?.code) === 2008) {
      return fail(res, 2008, "project quota exceeded for current merchant");
    }
    if (Number(error?.code) === 2010) {
      return fail(res, 2010, "create project requests are too frequent, please retry later");
    }
    throw error;
  }
}

/**
 * getProjectList 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getProjectList(req, res) {
  return ok(res, await listProjects(req.merchant.merchantId, req.query || {}));
}

/**
 * getProjectDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getProjectDetail(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, project);
}

/**
 * patchProject 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchProject(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await updateProject(project.projectId, req.body || {}));
}

/**
 * postDisableProject 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postDisableProject(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await disableProject(project.projectId));
}

/**
 * postEnableProject 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postEnableProject(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await enableProject(project.projectId));
}

/**
 * postCreateCredential 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postCreateCredential(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await CredentialService.create(project.projectId, "merchant_admin"));
}

/**
 * postRotateCredential 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postRotateCredential(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  return ok(res, await CredentialService.rotate(project.projectId, "merchant_admin"));
}

/**
 * getCredentialStatus 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getCredentialStatus(req, res) {
  const project = await getOwnedProject(req.params.projectId, req.merchant.merchantId, res);
  if (!project) return;
  const credential = await CredentialService.getStatus(project.projectId);
  if (!credential) return fail(res, 2003, "credential not found");
  return ok(res, credential);
}

