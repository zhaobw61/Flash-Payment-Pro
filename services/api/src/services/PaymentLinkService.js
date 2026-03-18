import { PaymentLinkModel } from "../models/index.js";
import { newId } from "../utils/id.js";
import { normalizeSharedPaymentRequest, signPaymentRequest } from "../lib/SignatureService.js";
import { buildPayUrl } from "../lib/UrlBuilder.js";

/**
 * 构建支付参数并做签名标准化。
 * @param {object} project 项目信息。
 * @param {object} source 来源参数（订单/链接）。
 * @returns {object}
 */
export function buildPayParams(project, source) {
  const now = Math.floor(Date.now() / 1000);
  const tokenCode = String(source.token || "").trim().toUpperCase();
  const tokenAddress = String(source.tokenAddress || "").trim();
  const tokenForSign = tokenCode === "TRX" ? "TRX" : (tokenAddress || source.token || "");

  const normalized = normalizeSharedPaymentRequest({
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
    token: tokenCode || "TRX",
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
  const base = {
    paymentLinkId,
    merchantId,
    projectId: payload.projectId,
    name: payload.name,
    amount: payload.amount,
    amountSun: payload.amountSun || payload.amount,
    token: payload.token || "",
    tokenAddress: payload.tokenAddress || "",
    redirect: payload.redirect || "",
    brand: payload.brand || project.brandName || "",
    lang: payload.lang || "zh",
    inWallet: Boolean(payload.inWallet),
    recipient: payload.recipient || project.recipientAddress,
    status: "active",
    createdAt: new Date().toISOString(),
  };

  const payParams = buildPayParams(project, base);
  const signature = signPaymentRequest(payParams);
  const paymentUrl = buildPayUrl({ ...payParams, signature });

  const link = { ...base, paymentUrl };
  await PaymentLinkModel.create(link);
  return link;
}

/**
 * 查询支付链接列表。
 * @param {string} projectId 项目ID（可选）。
 * @param {string} merchantId 商户ID。
 * @returns {Promise<object[]>}
 */
export async function listPaymentLinks(projectId, merchantId) {
  const query = { merchantId };
  if (projectId) query.projectId = projectId;
  return PaymentLinkModel.find(query).sort({ createdAt: -1 }).lean().exec();
}

/**
 * 按链接ID查询支付链接。
 * @param {string} paymentLinkId 支付链接ID。
 * @returns {Promise<object|null>}
 */
export async function getPaymentLink(paymentLinkId) {
  return PaymentLinkModel.findOne({ paymentLinkId }).lean().exec();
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
