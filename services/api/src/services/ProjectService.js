import { ProjectModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { env } from "../config/env.js";

/**
 * 校验商户等级是否允许创建指定项目模式。
 * @param {string} merchantTier 商户等级。
 * @param {string} mode 项目模式。
 * @returns {boolean}
 */
export function validateProjectMode(merchantTier, mode) {
  if (mode === "dedicated" && merchantTier !== "vip") {
    return false;
  }
  return true;
}

/**
 * 创建项目并写入数据库。
 * @param {object} payload 创建参数。
 * @param {object} merchant 商户信息。
 * @returns {Promise<object>}
 */
export async function createProject(payload, merchant) {
  const projectId = payload.projectId || newId("proj");
  const now = new Date().toISOString();
  const project = {
    projectId,
    merchantId: merchant.merchantId,
    name: payload.name,
    chain: payload.chain || "tron",
    network: payload.network || "nile",
    mode: payload.mode || "shared",
    status: "active",
    webhookUrl: payload.webhookUrl || "",
    feeRate: payload.feeRate ?? "0.01",
    brandName: payload.brandName || "",
    signerAddress: payload.signerAddress || merchant.walletAddress,
    recipientAddress: payload.recipientAddress || merchant.walletAddress,
    contractAddress: payload.contractAddress || (payload.mode === "shared" ? env.tronSharedContractAddress : ""),
    createdAt: now,
    updatedAt: now,
  };

  await ProjectModel.create(project);
  return project;
}

/**
 * 查询商户项目列表。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listProjects(merchantId) {
  return ProjectModel.find({ merchantId }).sort({ createdAt: -1 }).lean().exec();
}

/**
 * 按项目ID查询项目。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function getProject(projectId) {
  return ProjectModel.findOne({ projectId }).lean().exec();
}

/**
 * 校验项目归属关系。
 * @param {string} projectId 项目ID。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object|false|null>}
 */
export async function ensureProjectOwnership(projectId, merchantId) {
  const project = await getProject(projectId);
  if (!project) return null;
  if (project.merchantId !== merchantId) return false;
  return project;
}

/**
 * 更新项目字段。
 * @param {string} projectId 项目ID。
 * @param {object} payload 更新参数。
 * @returns {Promise<object|null>}
 */
export async function updateProject(projectId, payload) {
  const updatedAt = new Date().toISOString();
  await ProjectModel.updateOne({ projectId }, { $set: { ...payload, updatedAt } }).exec();
  return getProject(projectId);
}

/**
 * 禁用项目。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function disableProject(projectId) {
  return updateProject(projectId, { status: "disabled" });
}
