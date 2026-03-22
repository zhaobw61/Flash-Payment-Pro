import { PaymentLinkModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { normalizePaymentRequestWithProject } from "../lib/SignatureService.js";
import { normalizeDateRange, packPage, parsePagination } from "../utils/pagination.js";
import { getChainNetworkConfig } from "./ChainConfigService.js";

function normalizeFixedLinkUrls(link) {
  if (!link) return link;
  const checkoutUrl = link.checkoutUrl || `/fixed-pay/${link.paymentLinkId}`;
  return {
    ...link,
    checkoutUrl,
    paymentUrl: checkoutUrl,
  };
}

/**
 * 构建支付参数并做签名标准化。
 * @param {object} project 项目信息。
 * @param {object} source 来源参数（订单/链接）。
 * @returns {object}
 */
export async function buildPayParams(project, source) {
  const now = Math.floor(Date.now() / 1000);
  const tokenCode = String(source.token || "").trim().toUpperCase();
  const tokenAddress = String(source.tokenAddress || "").trim();
  const tokenForSign = tokenAddress || tokenCode || String(source.token || "").trim();
  const tokenDecimals = Number(source.tokenDecimals ?? 0);
  const displayAmount = String(source.displayAmount ?? source.amount ?? "");
  const networkConfig = await getChainNetworkConfig(project?.chain, project?.network, { includeInactive: true });
  if (!networkConfig?.chainId) {
    throw new Error(`chainId is not configured for ${String(project?.chain || "").trim()}/${String(project?.network || "").trim()}`);
  }

  const normalized = normalizePaymentRequestWithProject(project, {
    chainId: networkConfig.chainId,
    contractAddress: project.contractAddress,
    projectId: project.projectId,
    recipient: source.recipient || project.recipientAddress,
    amount: source.amountSun || source.amount,
    serialNo: source.merchantOrderNo || source.paymentLinkId,
    deadline: now + 1800,
    token: tokenForSign,
  });

  return {
    chainId: normalized.chainId,
    contractAddress: normalized.contractAddress,
    projectId: normalized.request.projectId,
    recipient: normalized.request.recipient,
    amount: normalized.request.amount,
    serialNo: normalized.request.serialNo,
    deadline: normalized.request.deadline,
    token: tokenCode,
    tokenAddress: normalized.request.token,
    tokenDecimals: Number.isFinite(tokenDecimals) && tokenDecimals >= 0 ? tokenDecimals : 0,
    displayAmount,
    redirect: source.redirect || "",
    brand: source.brand || project.brandName || "flash-payment",
    lang: source.lang || "zh",
    in_wallet: source.inWallet ? "1" : "0",
  };
}

/**
 * 创建固定金额支付链接。
 * @param {object} payload 创建参数。
 * @param {object} project 项目信息。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object>}
 */
export async function createFixedPriceLink(payload, project, merchantId) {
  const paymentLinkId = newId("plink");
  const checkoutUrl = `/fixed-pay/${paymentLinkId}`;
  const base = {
    paymentLinkId,
    merchantId,
    projectId: payload.projectId,
    chain: project.chain,
    network: project.network,
    mode: "fixed",
    name: payload.name,
    amount: payload.amount,
    amountSun: payload.amountSun || payload.amount,
    token: payload.token || "",
    tokenAddress: payload.tokenAddress || "",
    tokenDecimals: Number(payload.tokenDecimals || 0),
    redirect: payload.redirect || "",
    brand: payload.brand || project.brandName || "",
    lang: payload.lang || "zh",
    inWallet: Boolean(payload.inWallet),
    recipient: payload.recipient || project.recipientAddress,
    status: "active",
    createdAt: new Date().toISOString(),
    checkoutUrl,
    // 固定收款场景下，paymentUrl 即固定入口地址（可长期复用），
    // 实际链上支付链接会在买家打开入口后动态生成。
    paymentUrl: checkoutUrl,
  };

  await PaymentLinkModel.create(base);
  return normalizeFixedLinkUrls(base);
}

/**
 * 查询支付链接列表。
 * @param {string} projectId 项目ID（可选）。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listPaymentLinks(filters = {}, merchantId) {
  const query = { merchantId };
  if (filters.chain) query.chain = String(filters.chain).trim();
  if (filters.network) query.network = String(filters.network).trim();
  if (filters.projectId) query.projectId = filters.projectId;
  if (filters.status) query.status = filters.status;

  const keyword = String(filters.keyword || "").trim();
  if (keyword) {
    query.$or = [
      { paymentLinkId: { $regex: keyword, $options: "i" } },
      { name: { $regex: keyword, $options: "i" } },
    ];
  }

  const createdAtRange = normalizeDateRange(filters);
  if (createdAtRange) query.createdAt = createdAtRange;

  const { page, pageSize, skip } = parsePagination(filters, { page: 1, pageSize: 20, maxPageSize: 200 });
  const [items, total] = await Promise.all([
    PaymentLinkModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(pageSize).lean().exec(),
    PaymentLinkModel.countDocuments(query).exec(),
  ]);

  return packPage(items.map(normalizeFixedLinkUrls), total, page, pageSize);
}

/**
 * 按链接ID查询支付链接。
 * @param {string} paymentLinkId 支付链接ID。
 * @returns {Promise<object|null>}
 */
export async function getPaymentLink(paymentLinkId) {
  const link = await PaymentLinkModel.findOne({ paymentLinkId }).lean().exec();
  return normalizeFixedLinkUrls(link);
}

/**
 * 禁用支付链接。
 * @param {string} paymentLinkId 支付链接ID。
 * @returns {Promise<object|null>}
 */
export async function disablePaymentLink(paymentLinkId) {
  const old = await getPaymentLink(paymentLinkId);
  if (!old) return null;
  const updated = { ...old, status: "disabled" };
  await PaymentLinkModel.updateOne({ paymentLinkId }, { $set: { status: "disabled" } }).exec();
  return updated;
}

/**
 * 启用支付链接。
 * @param {string} paymentLinkId 支付链接ID。
 * @returns {Promise<object|null>}
 */
export async function enablePaymentLink(paymentLinkId) {
  const old = await getPaymentLink(paymentLinkId);
  if (!old) return null;
  const updated = { ...old, status: "active" };
  await PaymentLinkModel.updateOne({ paymentLinkId }, { $set: { status: "active" } }).exec();
  return updated;
}

/**
 * 更新固定收款链接。
 * @param {string} paymentLinkId 支付链接ID。
 * @param {object} patch 允许更新字段。
 * @returns {Promise<object|null>}
 */
export async function updatePaymentLink(paymentLinkId, patch = {}) {
  const old = await getPaymentLink(paymentLinkId);
  if (!old) return null;

  const next = {
    ...old,
    ...patch,
  };

  const setPayload = {
    name: next.name,
    amount: next.amount,
    amountSun: next.amountSun,
    token: next.token,
    tokenAddress: next.tokenAddress,
    tokenDecimals: Number(next.tokenDecimals || 0),
    redirect: next.redirect || "",
  };
  await PaymentLinkModel.updateOne({ paymentLinkId }, { $set: setPayload }).exec();
  return normalizeFixedLinkUrls({ ...old, ...setPayload });
}
