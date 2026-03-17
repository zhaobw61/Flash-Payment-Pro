import { getState } from "../models/store.js";
import { newId } from "../utils/id.js";
import { signPaymentRequest } from "./SignatureService.js";
import { buildPayUrl } from "./UrlBuilder.js";

const TRON_ZERO_ADDRESS = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function buildPayParams(project, source) {
  // 步骤1：生成秒级时间戳，用于计算签名过期时间。
  const now = Math.floor(Date.now() / 1000);

  // 步骤2：按支付页规范组装参数对象。
  return {
    chainId: "3448148188",
    contractAddress: project.contractAddress,
    projectId: project.projectId,
    recipient: source.recipient || project.recipientAddress,
    amount: source.amountSun || source.amount,
    serialNo: source.merchantOrderNo || source.paymentLinkId,
    deadline: now + 1800,
    // SharedPayment 当前仅支持 TRX（链上 token=address(0)）。
    token: source.tokenAddress || source.token || TRON_ZERO_ADDRESS,
    redirect: source.redirect || "",
    brand: source.brand || project.brandName || "flash-payment",
    lang: source.lang || "zh",
    in_wallet: source.inWallet ? "1" : "0",
  };
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function createFixedPriceLink(payload, project, merchantId) {
  // 步骤1：生成支付链接主键并构建基础业务字段。
  const paymentLinkId = newId("plink");
  const base = {
    paymentLinkId,
    merchantId,
    projectId: payload.projectId,
    name: payload.name,
    amount: payload.amount,
    amountSun: payload.amountSun || payload.amount,
    token: payload.token || "TRX",
    tokenAddress: payload.tokenAddress || TRON_ZERO_ADDRESS,
    redirect: payload.redirect || "",
    brand: payload.brand || project.brandName || "",
    lang: payload.lang || "zh",
    inWallet: Boolean(payload.inWallet),
    recipient: payload.recipient || project.recipientAddress,
    status: "active",
    createdAt: new Date().toISOString(),
  };

  // 步骤2：组装支付参数并生成签名。
  const payParams = buildPayParams(project, base);
  const signature = signPaymentRequest(payParams);

  // 步骤3：拼接支付 URL。
  const paymentUrl = buildPayUrl({ ...payParams, signature });

  // 步骤4：写入存储并返回完整链接对象。
  const link = { ...base, paymentUrl };
  getState().paymentLinks.set(paymentLinkId, link);
  return link;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function listPaymentLinks(projectId, merchantId) {
  // 步骤1：先在商户范围内查询支付链接。
  const items = [...getState().paymentLinks.values()].filter((item) => item.merchantId === merchantId);

  // 步骤2：未指定项目则直接返回。
  if (!projectId) return items;

  // 步骤3：指定项目时按 projectId 过滤。
  return items.filter((item) => item.projectId === projectId);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentLink(paymentLinkId) {
  // 步骤1：按链接 ID 查询，不存在返回 null。
  return getState().paymentLinks.get(paymentLinkId) || null;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function disablePaymentLink(paymentLinkId) {
  // 步骤1：先读取原链接记录。
  const old = getPaymentLink(paymentLinkId);
  if (!old) return null;

  // 步骤2：把状态置为 disabled。
  const updated = { ...old, status: "disabled" };

  // 步骤3：写回存储并返回更新结果。
  getState().paymentLinks.set(paymentLinkId, updated);
  return updated;
}
