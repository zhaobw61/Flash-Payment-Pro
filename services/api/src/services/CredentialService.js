import crypto from "crypto";
import { CredentialModel } from "../models/index.js";

/**
 * 构建项目凭证对象。
 * @param {string} projectId 项目ID。
 * @param {string} actor 操作人。
 * @returns {object}
 */
function makeCredential(projectId, actor) {
  return {
    projectId,
    apiKey: `fp_${crypto.randomBytes(8).toString("hex")}`,
    apiSecretMasked: "********",
    status: "active",
    rotatedBy: actor,
    rotatedAt: new Date().toISOString(),
  };
}

/**
 * 创建或覆盖项目凭证。
 * @param {string} projectId 项目ID。
 * @param {string} actor 操作人。
 * @returns {Promise<object>}
 */
export async function create(projectId, actor) {
  const credential = makeCredential(projectId, actor);
  await CredentialModel.updateOne({ projectId }, { $set: credential }, { upsert: true }).exec();
  return credential;
}

/**
 * 轮换项目凭证。
 * @param {string} projectId 项目ID。
 * @param {string} actor 操作人。
 * @returns {Promise<object>}
 */
export async function rotate(projectId, actor) {
  const credential = makeCredential(projectId, actor);
  await CredentialModel.updateOne({ projectId }, { $set: credential }, { upsert: true }).exec();
  return credential;
}

/**
 * 查询项目凭证状态。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function getStatus(projectId) {
  return CredentialModel.findOne({ projectId }).lean().exec();
}
