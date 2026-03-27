import {
  AdminAuditLogModel,
  MerchantModel,
  OrderModel,
  PaymentLinkModel,
  PaymentModel,
  ProjectModel,
  ScannerBatchModel,
  SettlementWithdrawalModel,
  TokenOptionModel,
  WebhookDeliveryModel,
} from "../models/index.js";
import { parsePagination, packPage } from "../utils/pagination.js";
import { fail, ok } from "../utils/response.js";
import { deliverEvent, getDeliveryById, retryDelivery } from "../services/WebhookService.js";
import { newId } from "../utils/id.js";
import {
  getChainNetworkConfig,
  getDefaultChainNetwork,
  listChainContracts,
  listChainNetworks,
  upsertChainContract,
  upsertChainNetwork,
} from "../services/ChainConfigService.js";
import { buildAddressCandidates, buildTokenCandidates } from "../services/PaymentRecordService.js";
import { getPlatformSupportSettings, updatePlatformSupportSettings } from "../services/SystemSettingService.js";

const ADMIN_STATS_CACHE_TTL_MS = 10_000;
const adminStatsCache = new Map();

function buildDateQuery(filters = {}) {
  const dateFrom = String(filters.dateFrom || "").trim();
  const dateTo = String(filters.dateTo || "").trim();
  if (!dateFrom && !dateTo) return null;
  const query = {};
  if (dateFrom) query.$gte = dateFrom;
  if (dateTo) query.$lte = dateTo;
  return query;
}

function toRegex(keyword) {
  const value = String(keyword || "").trim();
  if (!value) return null;
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

function getPathValue(obj, path) {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
}

function pickAuditPayload(body = {}, keys = []) {
  return keys.reduce((acc, key) => {
    if (body[key] !== undefined) acc[key] = body[key];
    return acc;
  }, {});
}

async function resolveScopeFromQuery(query = {}) {
  const chain = String(query.chain || "").trim();
  const network = String(query.network || "").trim();
  if (chain && network) return { chain, network };
  const fallback = await getDefaultChainNetwork();
  return {
    chain: chain || fallback.chain || "",
    network: network || fallback.network || "",
  };
}

async function getCachedAdminStats(cacheKey, loader, ttlMs = ADMIN_STATS_CACHE_TTL_MS) {
  const now = Date.now();
  const cached = adminStatsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) return cached.value;
  const value = await loader();
  adminStatsCache.set(cacheKey, {
    value,
    expiresAt: now + ttlMs,
  });
  if (adminStatsCache.size > 100) {
    for (const [key, entry] of adminStatsCache.entries()) {
      if (!entry || entry.expiresAt <= now) {
        adminStatsCache.delete(key);
      }
    }
  }
  return value;
}

async function logAdminAction(req, action, targetType, targetId, status, payload = {}, result = {}) {
  try {
    const now = new Date().toISOString();
    const rawIp = req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "";
    const ip = Array.isArray(rawIp) ? String(rawIp[0] || "") : String(rawIp).split(",")[0].trim();
    await AdminAuditLogModel.create({
      logId: newId("alog"),
      adminId: req.admin?.adminId || "unknown",
      username: req.admin?.username || "unknown",
      action,
      targetType,
      targetId: String(targetId || ""),
      status,
      ip,
      userAgent: String(req.headers["user-agent"] || ""),
      payload,
      result,
      createdAt: now,
    });
  } catch {
    // 审计日志失败不影响主流程
  }
}

async function enrichWithMerchant(items, merchantIdField = "merchantId") {
  const merchantIds = [...new Set(items.map((item) => getPathValue(item, merchantIdField)).filter(Boolean))];
  if (merchantIds.length === 0) return items;
  const merchants = await MerchantModel.find({ merchantId: { $in: merchantIds } })
    .select({ merchantId: 1, walletAddress: 1, tier: 1, status: 1 })
    .lean()
    .exec();
  const merchantMap = new Map(merchants.map((item) => [item.merchantId, item]));
  return items.map((item) => ({
    ...item,
    merchant: merchantMap.get(getPathValue(item, merchantIdField)) || null,
  }));
}

/**
 * getAdminDashboard 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminDashboard(req, res) {
  const [stats, latestBatch] = await Promise.all([
    getCachedAdminStats("dashboard:overview", async () => {
      const [merchantTotal, projectTotal, orderTotal, paymentTotal, pendingOrderTotal, withdrawalTotal] =
        await Promise.all([
          MerchantModel.countDocuments({}),
          ProjectModel.countDocuments({}),
          OrderModel.countDocuments({}),
          PaymentModel.countDocuments({}),
          OrderModel.countDocuments({ status: "pending" }),
          SettlementWithdrawalModel.countDocuments({}),
        ]);
      return {
        merchantTotal,
        projectTotal,
        orderTotal,
        paymentTotal,
        pendingOrderTotal,
        withdrawalTotal,
      };
    }),
    getCachedAdminStats("dashboard:latest-batch", async () => {
      return ScannerBatchModel.findOne({ recordType: "batch" }).sort({ createdAt: -1 }).lean().exec();
    }),
  ]);

  return ok(res, {
    ...stats,
    scanner: latestBatch
      ? {
          status: latestBatch.status,
          contractAddress: latestBatch.contractAddress,
          fromBlock: latestBatch.fromBlock,
          toBlock: latestBatch.toBlock,
          latestConfirmedBlock: latestBatch.latestConfirmedBlock,
          endedAt: latestBatch.endedAt,
        }
      : null,
  });
}

function sanitizeNetworkForAdmin(item = {}) {
  return {
    chain: String(item.chain || "").trim(),
    family: String(item.family || "").trim(),
    network: String(item.network || "").trim(),
    chainId: String(item.chainId || "").trim(),
    rpcUrl: String(item.rpcUrl || "").trim(),
    explorerBaseUrl: String(item.explorerBaseUrl || "").trim(),
    nativeToken: String(item.nativeToken || "").trim(),
    confirmations: Number(item.confirmations || 0),
    status: String(item.status || "").trim(),
    isDefault: Boolean(item.isDefault),
    sort: Number(item.sort || 100),
    createdAt: String(item.createdAt || ""),
    updatedAt: String(item.updatedAt || ""),
    apiKeyConfigured: Boolean(String(item.apiKey || "").trim()),
    writePrivateKeyConfigured: Boolean(String(item.writePrivateKey || "").trim()),
    signerPrivateKeyConfigured: Boolean(String(item.signerPrivateKey || "").trim()),
  };
}

/**
 * getAdminSystemContracts 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminSystemContracts(req, res) {
  const includeInactive = String(req.query?.includeInactive || "true").toLowerCase() === "true";
  const items = await listChainContracts({
    includeInactive,
    chain: req.query?.chain,
    network: req.query?.network,
  });
  return ok(res, { items });
}

/**
 * patchAdminSystemContract 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminSystemContract(req, res) {
  const chain = String(req.body?.chain || "").trim();
  const network = String(req.body?.network || "").trim();
  const contractType = String(req.body?.contractType || "").trim();
  const address = String(req.body?.address || "").trim();
  const version = String(req.body?.version || "v1").trim();
  const abiKey = String(req.body?.abiKey || "").trim();
  const status = String(req.body?.status || "active").trim().toLowerCase();
  const deployedAt = String(req.body?.deployedAt || "").trim();

  if (!chain || !network || !contractType || !address) {
    return fail(res, 1102, "chain/network/contractType/address are required");
  }

  const saved = await upsertChainContract({
    chain,
    network,
    contractType,
    address,
    version: version || "v1",
    abiKey,
    status,
    deployedAt,
  });

  await logAdminAction(
    req,
    "system.contract.upsert",
    "chain_contract",
    `${chain}:${network}:${contractType}`,
    "success",
    {
      chain,
      network,
      contractType,
      address,
      status,
      abiKey,
      version: version || "v1",
      deployedAt,
    },
    saved,
  );

  return ok(res, saved);
}

/**
 * getAdminSystemNetworks 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminSystemNetworks(req, res) {
  const includeInactive = String(req.query?.includeInactive || "true").toLowerCase() === "true";
  const items = await listChainNetworks({
    includeInactive,
    includeSensitive: true,
  });
  return ok(res, { items: items.map(sanitizeNetworkForAdmin) });
}

/**
 * patchAdminSystemNetwork 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminSystemNetwork(req, res) {
  const chain = String(req.body?.chain || "").trim().toLowerCase();
  const network = String(req.body?.network || "").trim().toLowerCase();
  const family = String(req.body?.family || chain).trim().toLowerCase();
  const chainId = String(req.body?.chainId || "").trim();
  const rpcUrl = String(req.body?.rpcUrl || "").trim();
  const apiKey = String(req.body?.apiKey || "").trim();
  const writePrivateKey = String(req.body?.writePrivateKey || "").trim();
  const signerPrivateKey = String(req.body?.signerPrivateKey || "").trim();
  const explorerBaseUrl = String(req.body?.explorerBaseUrl || "").trim();
  const nativeToken = String(req.body?.nativeToken || "").trim().toUpperCase();
  const confirmations = Number(req.body?.confirmations ?? 0);
  const status = String(req.body?.status || "active").trim().toLowerCase();
  const isDefault = req.body?.isDefault;
  const sort = Number(req.body?.sort ?? 100);

  if (!chain || !network || !family || !chainId || !rpcUrl || !nativeToken) {
    return fail(res, 1102, "chain/network/family/chainId/rpcUrl/nativeToken are required");
  }

  const saved = await upsertChainNetwork({
    chain,
    network,
    family,
    chainId,
    rpcUrl,
    apiKey,
    writePrivateKey,
    signerPrivateKey,
    explorerBaseUrl,
    nativeToken,
    confirmations,
    status,
    isDefault,
    sort,
    clearApiKey: req.body?.clearApiKey,
    clearWritePrivateKey: req.body?.clearWritePrivateKey,
    clearSignerPrivateKey: req.body?.clearSignerPrivateKey,
  });

  await logAdminAction(
    req,
    "system.network.upsert",
    "chain_network",
    `${chain}:${network}`,
    "success",
    {
      chain,
      network,
      family,
      chainId,
      rpcUrl,
      explorerBaseUrl,
      nativeToken,
      confirmations,
      status,
      isDefault:
        isDefault === true || isDefault === "true" || isDefault === 1 || isDefault === "1",
      sort,
      apiKeyConfigured: Boolean(apiKey),
      writePrivateKeyConfigured: Boolean(writePrivateKey),
      signerPrivateKeyConfigured: Boolean(signerPrivateKey),
    },
    sanitizeNetworkForAdmin(saved),
  );

  return ok(res, sanitizeNetworkForAdmin(saved));
}

/**
 * getAdminMerchants 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminMerchants(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const keywordRegex = toRegex(req.query?.keyword);
  const status = String(req.query?.status || "").trim();
  const query = {};
  if (status) query.status = status;
  if (keywordRegex) {
    query.$or = [{ merchantId: keywordRegex }, { walletAddress: keywordRegex }];
  }

  const [items, total] = await Promise.all([
    MerchantModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    MerchantModel.countDocuments(query),
  ]);
  return ok(res, packPage(items, total, page, pageSize));
}

/**
 * getAdminMerchantDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminMerchantDetail(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  if (!merchantId) return fail(res, 1102, "merchantId is required");

  const merchant = await MerchantModel.findOne({ merchantId }).lean().exec();
  if (!merchant) return fail(res, 2001, "merchant not found");

  const stats = await getCachedAdminStats(`merchant-detail:${merchantId}`, async () => {
    const [projectTotal, activeProjectTotal, orderTotal, paymentTotal, withdrawalTotal] = await Promise.all([
      ProjectModel.countDocuments({ merchantId }),
      ProjectModel.countDocuments({ merchantId, status: "active" }),
      OrderModel.countDocuments({ merchantId }),
      PaymentModel.countDocuments({ merchantId }),
      SettlementWithdrawalModel.countDocuments({ merchantId }),
    ]);
    return {
      projectTotal,
      activeProjectTotal,
      orderTotal,
      paymentTotal,
      withdrawalTotal,
    };
  });

  return ok(res, {
    ...merchant,
    stats,
  });
}

/**
 * patchAdminMerchantProjectLimit 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminMerchantProjectLimit(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  const projectLimit = Number(req.body?.projectLimit || 0);
  if (!merchantId) return fail(res, 1102, "merchantId is required");
  if (!Number.isFinite(projectLimit) || projectLimit < 1) {
    return fail(res, 1102, "projectLimit must be an integer >= 1");
  }

  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    { $set: { projectLimit: Math.trunc(projectLimit), updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  await logAdminAction(
    req,
    "merchant.project_limit.update",
    "merchant",
    merchantId,
    "success",
    { projectLimit },
    { merchantId, projectLimit: updated.projectLimit },
  );
  return ok(res, updated);
}

/**
 * patchAdminMerchantTier 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminMerchantTier(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  const tier = String(req.body?.tier || "").trim();
  if (!merchantId) return fail(res, 1102, "merchantId is required");
  if (!["normal", "vip"].includes(tier)) {
    return fail(res, 1102, "tier must be one of: normal, vip");
  }
  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    { $set: { tier, updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  await logAdminAction(req, "merchant.tier.update", "merchant", merchantId, "success", { tier }, { merchantId, tier });
  return ok(res, updated);
}

/**
 * postAdminMerchantResetCreateRate 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminMerchantResetCreateRate(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  if (!merchantId) return fail(res, 1102, "merchantId is required");

  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    {
      $set: {
        projectCreateRateWindowStartedAt: 0,
        projectCreateRateCount: 0,
        updatedAt: now,
      },
    },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  await logAdminAction(req, "merchant.create_rate.reset", "merchant", merchantId, "success");
  return ok(res, updated);
}

/**
 * postAdminMerchantEnable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminMerchantEnable(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  if (!merchantId) return fail(res, 1102, "merchantId is required");
  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    { $set: { status: "active", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  await logAdminAction(req, "merchant.enable", "merchant", merchantId, "success");
  return ok(res, updated);
}

/**
 * postAdminMerchantDisable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminMerchantDisable(req, res) {
  const merchantId = String(req.params?.merchantId || "").trim();
  if (!merchantId) return fail(res, 1102, "merchantId is required");
  const now = new Date().toISOString();
  const updated = await MerchantModel.findOneAndUpdate(
    { merchantId },
    { $set: { status: "disabled", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!updated) return fail(res, 2001, "merchant not found");
  await logAdminAction(req, "merchant.disable", "merchant", merchantId, "success");
  return ok(res, updated);
}

/**
 * getAdminProjects 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminProjects(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const keywordRegex = toRegex(req.query?.keyword);
  const status = String(req.query?.status || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const chain = String(req.query?.chain || "").trim();
  const network = String(req.query?.network || "").trim();
  if (status) query.status = status;
  if (merchantId) query.merchantId = merchantId;
  if (chain) query.chain = chain;
  if (network) query.network = network;
  if (keywordRegex) {
    query.$or = [
      { projectId: keywordRegex },
      { name: keywordRegex },
      { contractAddress: keywordRegex },
      { recipientAddress: keywordRegex },
      { supportEmail: keywordRegex },
      { supportTelegram: keywordRegex },
    ];
  }

  const [items, total] = await Promise.all([
    ProjectModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    ProjectModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

/**
 * getAdminPaymentLinks 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminPaymentLinks(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const mode = String(req.query?.mode || "").trim().toLowerCase();
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const keywordRegex = toRegex(req.query?.keyword);
  if (mode) query.mode = mode === "flexible" ? "flexible" : "fixed";
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (keywordRegex) {
    query.$or = [{ paymentLinkId: keywordRegex }, { name: keywordRegex }, { checkoutUrl: keywordRegex }];
  }

  const [items, total] = await Promise.all([
    PaymentLinkModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentLinkModel.countDocuments(query),
  ]);
  const projectIds = [...new Set(items.map((item) => item.projectId).filter(Boolean))];
  const projects = await ProjectModel.find(
    { projectId: { $in: projectIds } },
    { projectId: 1, name: 1, merchantId: 1 },
  ).lean().exec();
  const projectMap = new Map(projects.map((item) => [item.projectId, item]));
  const withProject = items.map((item) => ({
    ...item,
    project: projectMap.get(item.projectId) || null,
  }));
  return ok(res, packPage(await enrichWithMerchant(withProject), total, page, pageSize));
}

/**
 * postAdminProjectEnable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminProjectEnable(req, res) {
  const projectId = String(req.params?.projectId || "").trim();
  if (!projectId) return fail(res, 1102, "projectId is required");
  const now = new Date().toISOString();
  const project = await ProjectModel.findOneAndUpdate(
    { projectId },
    { $set: { status: "active", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!project) return fail(res, 2001, "project not found");
  await logAdminAction(req, "project.enable", "project", projectId, "success");
  return ok(res, project);
}

/**
 * postAdminProjectDisable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminProjectDisable(req, res) {
  const projectId = String(req.params?.projectId || "").trim();
  if (!projectId) return fail(res, 1102, "projectId is required");
  const now = new Date().toISOString();
  const project = await ProjectModel.findOneAndUpdate(
    { projectId },
    { $set: { status: "disabled", updatedAt: now } },
    { new: true, lean: true },
  ).exec();
  if (!project) return fail(res, 2001, "project not found");
  await logAdminAction(req, "project.disable", "project", projectId, "success");
  return ok(res, project);
}

/**
 * postAdminPaymentLinkEnable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminPaymentLinkEnable(req, res) {
  const paymentLinkId = String(req.params?.paymentLinkId || "").trim();
  if (!paymentLinkId) return fail(res, 1102, "paymentLinkId is required");
  const link = await PaymentLinkModel.findOneAndUpdate(
    { paymentLinkId },
    { $set: { status: "active" } },
    { new: true, lean: true },
  ).exec();
  if (!link) return fail(res, 2001, "payment link not found");
  await logAdminAction(req, "payment_link.enable", "payment_link", paymentLinkId, "success");
  return ok(res, link);
}

/**
 * postAdminPaymentLinkDisable 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminPaymentLinkDisable(req, res) {
  const paymentLinkId = String(req.params?.paymentLinkId || "").trim();
  if (!paymentLinkId) return fail(res, 1102, "paymentLinkId is required");
  const link = await PaymentLinkModel.findOneAndUpdate(
    { paymentLinkId },
    { $set: { status: "disabled" } },
    { new: true, lean: true },
  ).exec();
  if (!link) return fail(res, 2001, "payment link not found");
  await logAdminAction(req, "payment_link.disable", "payment_link", paymentLinkId, "success");
  return ok(res, link);
}

/**
 * getAdminOrders 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminOrders(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const merchantOrderNo = String(req.query?.merchantOrderNo || "").trim();
  const dateRange = buildDateQuery(req.query || {});

  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (merchantOrderNo) query.merchantOrderNo = new RegExp(merchantOrderNo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    OrderModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    OrderModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

/**
 * getAdminPayments 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminPayments(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const scope = await resolveScopeFromQuery(req.query || {});
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const txHash = String(req.query?.txHash || "").trim();
  const token = String(req.query?.token || "").trim();
  const payer = String(req.query?.payer || "").trim();
  const merchantOrderNo = String(req.query?.merchantOrderNo || "").trim();
  const dateRange = buildDateQuery(req.query || {});

  if (scope.chain) query.chain = scope.chain;
  if (scope.network) query.network = scope.network;
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (txHash) query.txHash = new RegExp(txHash.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (token) query.token = { $in: await buildTokenCandidates(token, scope) };
  if (payer) query.payerKey = { $in: buildAddressCandidates(payer).map((item) => item.toLowerCase()) };
  if (merchantOrderNo) query.merchantOrderNo = new RegExp(merchantOrderNo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    PaymentModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

/**
 * getAdminWithdrawals 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminWithdrawals(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const scope = await resolveScopeFromQuery(req.query || {});
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const merchantId = String(req.query?.merchantId || "").trim();
  const token = String(req.query?.token || "").trim();
  const source = String(req.query?.source || "").trim();
  const txid = String(req.query?.txid || "").trim();
  const toAddress = String(req.query?.toAddress || "").trim();
  const dateRange = buildDateQuery(req.query || {});
  if (scope.chain) query.chain = scope.chain;
  if (scope.network) query.network = scope.network;
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (merchantId) query.merchantId = merchantId;
  if (token) query.token = token;
  if (source) query.source = source;
  if (txid) query.txid = new RegExp(txid.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (toAddress) query.toAddress = new RegExp(toAddress.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    SettlementWithdrawalModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    SettlementWithdrawalModel.countDocuments(query),
  ]);
  return ok(res, packPage(await enrichWithMerchant(items), total, page, pageSize));
}

/**
 * getAdminPlatformSupport 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminPlatformSupport(req, res) {
  return ok(res, await getPlatformSupportSettings());
}

/**
 * patchAdminPlatformSupport 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminPlatformSupport(req, res) {
  const payload = {
    supportEmail: String(req.body?.supportEmail || "").trim(),
    supportTelegram: String(req.body?.supportTelegram || "").trim(),
  };
  const result = await updatePlatformSupportSettings(payload, req.admin?.username || req.admin?.adminId || "");
  await logAdminAction(req, "platform.support.update", "system_setting", "platform_support", "success", payload, result);
  return ok(res, result);
}

/**
 * postAdminWithdrawalRecord 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminWithdrawalRecord(req, res) {
  const txid = String(req.body?.txid || "").trim();
  const token = String(req.body?.token || "").trim().toUpperCase();
  const tokenAddress = String(req.body?.tokenAddress || "").trim();
  const tokenDecimals = Number(req.body?.tokenDecimals ?? NaN);
  const chain = String(req.body?.chain || "").trim();
  const network = String(req.body?.network || "").trim();
  const amount = String(req.body?.amount || "").trim();
  const amountSun = String(req.body?.amountSun || "").trim();
  const toAddress = String(req.body?.toAddress || "").trim();
  const walletAddress = String(req.body?.walletAddress || "").trim();
  const contractAddress = String(req.body?.contractAddress || "").trim();
  const status = String(req.body?.status || "submitted").trim();

  if (!txid) return fail(res, 1102, "txid is required");
  if (!chain) return fail(res, 1102, "chain is required");
  if (!network) return fail(res, 1102, "network is required");
  if (!token) return fail(res, 1102, "token is required");
  if (!amount) return fail(res, 1102, "amount is required");
  if (!Number.isFinite(tokenDecimals) || tokenDecimals < 0) return fail(res, 1102, "tokenDecimals must be >= 0");
  if (!amountSun || !/^\d+$/.test(amountSun)) return fail(res, 1102, "amountSun must be a positive integer string");
  if (!toAddress) return fail(res, 1102, "toAddress is required");
  if (!walletAddress) return fail(res, 1102, "walletAddress is required");
  if (!contractAddress) return fail(res, 1102, "contractAddress is required");

  const existed = await SettlementWithdrawalModel.findOne({ merchantId: "__admin__", txid }).lean().exec();
  if (existed) return ok(res, existed);

  const now = new Date().toISOString();
  const record = {
    withdrawalId: newId("wd"),
    merchantId: "__admin__",
    projectId: "",
    chain,
    network,
    walletAddress,
    contractAddress,
    token,
    tokenAddress,
    tokenDecimals: Math.trunc(tokenDecimals),
    amount,
    amountSun,
    toAddress,
    status,
    txid,
    source: "admin_console",
    createdAt: now,
    updatedAt: now,
    finishedAt: now,
  };
  await SettlementWithdrawalModel.create(record);
  await logAdminAction(req, "admin.withdraw.record", "settlement_withdrawal", record.withdrawalId, "success", {
    chain,
    network,
    txid,
    token,
    amount,
    amountSun,
    toAddress,
  });
  return ok(res, record);
}

/**
 * getAdminWebhookDeliveries 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminWebhookDeliveries(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const status = String(req.query?.status || "").trim();
  const projectId = String(req.query?.projectId || "").trim();
  const eventType = String(req.query?.eventType || "").trim();
  const dateRange = buildDateQuery(req.query || {});
  if (status) query.status = status;
  if (projectId) query.projectId = projectId;
  if (eventType) query.eventType = eventType;
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    WebhookDeliveryModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    WebhookDeliveryModel.countDocuments(query),
  ]);

  const projectIds = [...new Set(items.map((item) => item.projectId).filter(Boolean))];
  const projects = await ProjectModel.find({ projectId: { $in: projectIds } })
    .select({ projectId: 1, merchantId: 1, name: 1 })
    .lean()
    .exec();
  const projectMap = new Map(projects.map((project) => [project.projectId, project]));
  const withProject = items.map((item) => ({
    ...item,
    project: projectMap.get(item.projectId) || null,
  }));

  return ok(res, packPage(await enrichWithMerchant(withProject, "project.merchantId"), total, page, pageSize));
}

/**
 * postAdminWebhookDeliveryRetry 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postAdminWebhookDeliveryRetry(req, res) {
  const deliveryId = String(req.params?.deliveryId || "").trim();
  if (!deliveryId) return fail(res, 1102, "deliveryId is required");

  const delivery = await getDeliveryById(deliveryId);
  if (!delivery) return fail(res, 4002, "delivery not found");
  const updated = await retryDelivery(deliveryId);
  if (!updated) return fail(res, 4002, "delivery not found");
  const retried = await deliverEvent(updated.deliveryId);
  await logAdminAction(req, "webhook.delivery.retry", "webhook_delivery", deliveryId, "success");
  return ok(res, retried);
}

/**
 * getAdminScannerBatches 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminScannerBatches(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 50, maxPageSize: 200 });
  const query = {};
  const chain = String(req.query?.chain || "").trim();
  const network = String(req.query?.network || "").trim();
  const status = String(req.query?.status || "").trim();
  const contractAddress = String(req.query?.contractAddress || "").trim();
  const recordType = String(req.query?.recordType || "").trim();
  if (chain) query.chain = chain;
  if (network) query.network = network;
  if (status) query.status = status;
  if (contractAddress) query.contractAddress = contractAddress;
  if (recordType) query.recordType = recordType;

  const [items, total] = await Promise.all([
    ScannerBatchModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    ScannerBatchModel.countDocuments(query),
  ]);
  return ok(res, packPage(items, total, page, pageSize));
}

/**
 * getAdminTokenOptions 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminTokenOptions(req, res) {
  const includeInactive = String(req.query?.includeInactive || "").toLowerCase() === "true";
  const scope = await resolveScopeFromQuery(req.query || {});
  const query = {
    chain: scope.chain,
    network: scope.network,
  };
  if (!includeInactive) query.status = "active";

  const items = await TokenOptionModel.find(query).sort({ sort: 1, code: 1 }).lean().exec();
  return ok(res, { items });
}

/**
 * patchAdminTokenOption 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchAdminTokenOption(req, res) {
  const code = String(req.params?.code || "").trim().toUpperCase();
  if (!code) return fail(res, 1102, "token code is required");
  const scope = await resolveScopeFromQuery(req.query || {});

  const current = await TokenOptionModel.findOne({
    chain: scope.chain,
    network: scope.network,
    code,
  }).lean();
  if (!current) return fail(res, 2001, "token option not found");
  const networkConfig = await getChainNetworkConfig(scope.chain, scope.network, { includeInactive: true }).catch(() => null);
  const nativeCode = String(networkConfig?.nativeToken || (current.isNative ? current.code : "") || "").trim().toUpperCase();

  const patch = pickAuditPayload(req.body || {}, [
    "name",
    "symbol",
    "icon",
    "status",
    "sort",
    "contractAddress",
    "decimals",
  ]);
  if (patch.status && !["active", "inactive"].includes(String(patch.status))) {
    return fail(res, 1102, "status must be active or inactive");
  }
  if (nativeCode && code === nativeCode && String(patch.status || "") === "inactive") {
    return fail(res, 1102, `${nativeCode} cannot be disabled`);
  }
  if (patch.sort !== undefined) {
    const sortNum = Number(patch.sort);
    if (!Number.isFinite(sortNum) || sortNum < 0) return fail(res, 1102, "sort must be >= 0");
    patch.sort = Math.trunc(sortNum);
  }
  if (patch.decimals !== undefined) {
    const decimalsNum = Number(patch.decimals);
    if (!Number.isFinite(decimalsNum) || decimalsNum < 0) return fail(res, 1102, "decimals must be >= 0");
    patch.decimals = Math.trunc(decimalsNum);
  }
  patch.updatedAt = new Date().toISOString();

  const updated = await TokenOptionModel.findOneAndUpdate(
    { chain: scope.chain, network: scope.network, code },
    { $set: patch },
    { new: true, lean: true },
  ).exec();
  await logAdminAction(req, "token.option.update", "token", code, "success", patch, {
    code,
    status: updated?.status,
    sort: updated?.sort,
  });
  return ok(res, updated);
}

/**
 * getAdminAuditLogs 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getAdminAuditLogs(req, res) {
  const { page, pageSize, skip } = parsePagination(req.query || {}, { page: 1, pageSize: 20, maxPageSize: 200 });
  const query = {};
  const action = String(req.query?.action || "").trim();
  const adminId = String(req.query?.adminId || "").trim();
  const targetType = String(req.query?.targetType || "").trim();
  const dateRange = buildDateQuery(req.query || {});
  if (action) query.action = action;
  if (adminId) query.adminId = adminId;
  if (targetType) query.targetType = targetType;
  if (dateRange) query.createdAt = dateRange;

  const [items, total] = await Promise.all([
    AdminAuditLogModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    AdminAuditLogModel.countDocuments(query),
  ]);
  return ok(res, packPage(items, total, page, pageSize));
}

