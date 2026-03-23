import { MerchantModel, ProjectModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { packPage, parsePagination } from "../utils/pagination.js";
import { getChainNetworkConfig, getDefaultChainNetwork, listChainContracts } from "./ChainConfigService.js";
import { env } from "../config/env.js";

const SHARED_PROJECT_MODE = "shared";
const PROJECT_UPDATE_FIELDS = [
  "name",
  "webhookUrl",
  "feeRate",
  "brandName",
  "supportEmail",
  "supportTelegram",
  "signerAddress",
  "recipientAddress",
  "contractAddress",
];
const PROJECT_CREATE_RATE_LIMIT_CODE = 2010;
const PROJECT_QUOTA_EXCEEDED_CODE = 2008;

function createServiceError(message, code, statusCode = 400) {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

function resolveMerchantProjectLimit(merchant = {}) {
  const configured = Number(merchant.projectLimit);
  if (Number.isFinite(configured) && configured > 0) return Math.floor(configured);
  return Math.max(1, Number(env.merchantDefaultProjectLimit || 2));
}

async function checkProjectCreateRateLimit(merchantId) {
  const windowSec = Math.max(1, Number(env.merchantProjectCreateRateWindowSec || 60));
  const maxInWindow = Math.max(1, Number(env.merchantProjectCreateRateMax || 5));
  const windowMs = windowSec * 1000;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const merchant = await MerchantModel.findOneAndUpdate(
    { merchantId },
    [
      {
        $set: {
          __elapsedMs: {
            $subtract: [nowMs, { $ifNull: ["$projectCreateRateWindowStartedAt", 0] }],
          },
        },
      },
      {
        $set: {
          projectCreateRateWindowStartedAt: {
            $cond: [
              { $gte: ["$__elapsedMs", windowMs] },
              nowMs,
              { $ifNull: ["$projectCreateRateWindowStartedAt", nowMs] },
            ],
          },
          projectCreateRateCount: {
            $cond: [
              { $gte: ["$__elapsedMs", windowMs] },
              1,
              { $add: [{ $ifNull: ["$projectCreateRateCount", 0] }, 1] },
            ],
          },
          updatedAt: nowIso,
        },
      },
      { $unset: "__elapsedMs" },
    ],
    { new: true, lean: true },
  ).exec();

  if (!merchant) return;
  if (Number(merchant.projectCreateRateCount || 0) > maxInWindow) {
    throw createServiceError(
      `create project rate limited: max ${maxInWindow} requests in ${windowSec}s`,
      PROJECT_CREATE_RATE_LIMIT_CODE,
      429,
    );
  }
}

async function checkProjectQuota(merchant) {
  const limit = resolveMerchantProjectLimit(merchant);
  const current = await ProjectModel.countDocuments({
    merchantId: merchant.merchantId,
    status: { $ne: "disabled" },
  }).exec();
  if (current >= limit) {
    throw createServiceError(`project quota exceeded: limit=${limit}`, PROJECT_QUOTA_EXCEEDED_CODE, 400);
  }
}

/**
 * 当前服务端仅支持 shared 项目模式。
 * @param {string} mode 项目模式。
 * @returns {boolean}
 */
export function isSupportedProjectMode(mode) {
  return !mode || mode === SHARED_PROJECT_MODE;
}

/**
 * 过滤允许更新的项目字段，避免接口直接覆盖关键归属字段。
 * @param {object} payload 原始更新参数。
 * @returns {object}
 */
function pickProjectUpdates(payload = {}) {
  return PROJECT_UPDATE_FIELDS.reduce((result, key) => {
    if (payload[key] !== undefined) result[key] = payload[key];
    return result;
  }, {});
}

/**
 * 创建项目并写入数据库。
 * @param {object} payload 创建参数。
 * @param {object} merchant 商户信息。
 * @returns {Promise<object>}
 */
export async function createProject(payload, merchant) {
  await checkProjectCreateRateLimit(merchant.merchantId);
  await checkProjectQuota(merchant);

  const defaultNetwork = await getDefaultChainNetwork();
  const chain = String(payload.chain || defaultNetwork.chain || "tron").trim();
  const network = String(payload.network || defaultNetwork.network || "").trim();
  const activeNetwork = await getChainNetworkConfig(chain, network, { includeInactive: false, includeSensitive: false });
  if (!activeNetwork) {
    throw createServiceError(`chain network disabled: ${chain || "unknown"}/${network || "unknown"}`, 2002, 400);
  }
  const contracts = await listChainContracts({ includeInactive: false, chain, network });
  const sharedContract = contracts.find((item) => item.contractType === "shared_payment");
  const contractAddress = String(payload.contractAddress || sharedContract?.address || "").trim();

  if (!contractAddress) {
    throw createServiceError(
      `shared payment contract is not configured for ${chain || "unknown"}/${network || "unknown"}`,
      5003,
      500,
    );
  }

  const projectId = payload.projectId || newId("proj");
  const now = new Date().toISOString();
  const project = {
    projectId,
    merchantId: merchant.merchantId,
    name: payload.name,
    chain,
    network,
    contractType: payload.contractType || sharedContract?.contractType || "shared_payment",
    mode: SHARED_PROJECT_MODE,
    status: "active",
    webhookUrl: payload.webhookUrl || "",
    feeRate: payload.feeRate ?? "0.01",
    brandName: payload.brandName || "",
    supportEmail: payload.supportEmail || "",
    supportTelegram: payload.supportTelegram || "",
    signerAddress: payload.signerAddress || merchant.walletAddress,
    recipientAddress: payload.recipientAddress || merchant.walletAddress,
    contractAddress,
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
export async function listProjects(merchantId, filters = {}) {
  const query = { merchantId };
  const keyword = String(filters.keyword || "").trim();
  if (filters.status) query.status = filters.status;
  if (keyword) {
    query.$or = [
      { projectId: { $regex: keyword, $options: "i" } },
      { name: { $regex: keyword, $options: "i" } },
      { contractAddress: { $regex: keyword, $options: "i" } },
      { recipientAddress: { $regex: keyword, $options: "i" } },
      { supportEmail: { $regex: keyword, $options: "i" } },
      { supportTelegram: { $regex: keyword, $options: "i" } },
    ];
  }
  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    ProjectModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    ProjectModel.countDocuments(query).exec(),
  ]);
  return packPage(items, total, page, pageSize);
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
 * 批量查询项目。
 * @param {string[]} projectIds 项目ID列表。
 * @returns {Promise<object[]>}
 */
export async function getProjectsByIds(projectIds = []) {
  const normalized = [...new Set((projectIds || []).map((item) => String(item || "").trim()).filter(Boolean))];
  if (normalized.length === 0) return [];
  return ProjectModel.find({ projectId: { $in: normalized } }).lean().exec();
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

export async function ensureProjectScopeActive(project) {
  const chain = String(project?.chain || "").trim();
  const network = String(project?.network || "").trim();
  if (!chain || !network) {
    throw createServiceError("project chain/network is missing", 2002, 400);
  }
  const activeNetwork = await getChainNetworkConfig(chain, network, {
    includeInactive: false,
    includeSensitive: false,
  });
  if (!activeNetwork) {
    throw createServiceError(`project chain/network is disabled: ${chain}/${network}`, 2002, 400);
  }
  return activeNetwork;
}

/**
 * 更新项目字段。
 * @param {string} projectId 项目ID。
 * @param {object} payload 更新参数。
 * @returns {Promise<object|null>}
 */
export async function updateProject(projectId, payload) {
  const updatedAt = new Date().toISOString();
  const updates = pickProjectUpdates(payload);
  await ProjectModel.updateOne({ projectId }, { $set: { ...updates, updatedAt } }).exec();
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

/**
 * 启用项目。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function enableProject(projectId) {
  return updateProject(projectId, { status: "active" });
}
