import crypto from "crypto";
import { getState } from "../models/store.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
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

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function create(projectId, actor) {
  const credential = makeCredential(projectId, actor);
  getState().credentials.set(projectId, credential);
  return credential;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function rotate(projectId, actor) {
  const credential = makeCredential(projectId, actor);
  getState().credentials.set(projectId, credential);
  return credential;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getStatus(projectId) {
  return getState().credentials.get(projectId) || null;
}
