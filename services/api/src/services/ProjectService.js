import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";
import { env } from "../config/env.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function validateProjectMode(merchantTier, mode) {
  if (mode === "dedicated" && merchantTier !== "vip") {
    return false;
  }
  return true;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function createProject(payload, merchant) {
  const projectId = payload.projectId || newId("proj");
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
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  getState().projects.set(projectId, project);
  return project;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function listProjects(merchantId) {
  return [...getState().projects.values()].filter((p) => p.merchantId === merchantId);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getProject(projectId) {
  return getState().projects.get(projectId) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function ensureProjectOwnership(projectId, merchantId) {
  const project = getProject(projectId);
  if (!project) return null;
  if (project.merchantId !== merchantId) return false;
  return project;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function updateProject(projectId, payload) {
  const old = getProject(projectId);
  if (!old) return null;
  const updated = { ...old, ...payload, updatedAt: new Date().toISOString() };
  getState().projects.set(projectId, updated);
  return updated;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function disableProject(projectId) {
  return updateProject(projectId, { status: "disabled" });
}
