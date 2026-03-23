import { ok, fail } from "../utils/response.js";
import {
  buildPayParams,
  createFixedPriceLink,
  disablePaymentLink,
  enablePaymentLink,
  getPaymentLink,
  listPaymentLinks,
  updatePaymentLink,
} from "../services/PaymentLinkService.js";
import { ensureProjectOwnership, ensureProjectScopeActive, getProject } from "../services/ProjectService.js";
import { parseDisplayAmount, toSun } from "../lib/AmountService.js";
import { resolveSupportedToken } from "../services/TokenService.js";
import { createOrder, validateSerialNo } from "../services/OrderService.js";
import { signProjectPaymentRequest } from "../lib/SignatureService.js";
import { buildPayUrl } from "../lib/UrlBuilder.js";
import { getPlatformSupportSettings } from "../services/SystemSettingService.js";

/**
 * postPaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postPaymentLink(req, res) {
  const payload = req.body || {};
  if (!payload.projectId || !payload.name || !payload.amount) {
    return fail(res, 3004, "projectId/name/amount are required");
  }

  const project = await ensureProjectOwnership(payload.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");
  try {
    await ensureProjectScopeActive(project);
  } catch (scopeError) {
    return fail(res, 2002, scopeError?.message || "project chain/network disabled");
  }

  let selectedToken;
  try {
    selectedToken = await resolveSupportedToken({
      token: payload.token,
      tokenAddress: payload.tokenAddress,
      chain: project.chain,
      network: project.network,
    });
  } catch (error) {
    return fail(res, 3008, error.message || "unsupported token");
  }

  const amount = parseDisplayAmount(payload.amount, selectedToken.decimals);
  const amountSun = toSun(payload.amount, selectedToken.decimals);
  if (!amount || !amountSun) return fail(res, 3006, "invalid amount");

  try {
    return ok(
      res,
      await createFixedPriceLink(
        {
          ...payload,
          amount,
          amountSun,
          token: selectedToken.code,
          tokenAddress: selectedToken.contractAddress,
          tokenDecimals: selectedToken.decimals,
        },
        project,
        req.merchant.merchantId,
      ),
    );
  } catch (error) {
    return fail(res, 3007, error.message || "failed to build signed pay params");
  }
}

/**
 * getPaymentLinkList 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentLinkList(req, res) {
  return ok(res, await listPaymentLinks(req.query || {}, req.merchant.merchantId));
}

/**
 * getPaymentLinkDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentLinkDetail(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, link);
}

/**
 * postDisablePaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postDisablePaymentLink(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, await disablePaymentLink(req.params.paymentLinkId));
}

/**
 * postEnablePaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postEnablePaymentLink(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, await enablePaymentLink(req.params.paymentLinkId));
}

/**
 * patchPaymentLink 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function patchPaymentLink(req, res) {
  const payload = req.body || {};
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");

  const patch = {};
  let selectedToken = null;

  try {
    selectedToken = await resolveSupportedToken({
      token: payload.token !== undefined ? payload.token : link.token,
      tokenAddress: payload.tokenAddress !== undefined ? payload.tokenAddress : link.tokenAddress,
      chain: link.chain,
      network: link.network,
    });
  } catch (error) {
    if (payload.token !== undefined || payload.tokenAddress !== undefined) {
      return fail(res, 3008, error.message || "unsupported token");
    }
  }

  if (payload.name !== undefined) {
    const name = String(payload.name || "").trim();
    if (!name) return fail(res, 3004, "name cannot be empty");
    patch.name = name;
  }

  if (payload.amount !== undefined) {
    const amount = parseDisplayAmount(payload.amount, selectedToken?.decimals);
    const amountSun = toSun(payload.amount, selectedToken?.decimals);
    if (!amount || !amountSun) return fail(res, 3006, "invalid amount");
    patch.amount = amount;
    patch.amountSun = amountSun;
  }

  const hasTokenPatch = payload.token !== undefined || payload.tokenAddress !== undefined;
  if (hasTokenPatch) {
    patch.token = selectedToken.code;
    patch.tokenAddress = selectedToken.contractAddress;
    patch.tokenDecimals = selectedToken.decimals;
  }

  if (payload.redirect !== undefined) {
    patch.redirect = String(payload.redirect || "").trim();
  }

  if (Object.keys(patch).length === 0) {
    return ok(res, link);
  }
  return ok(res, await updatePaymentLink(req.params.paymentLinkId, patch));
}

function newFixedSerialNo(paymentLinkId) {
  const random = Math.floor(Math.random() * 100000);
  return `FL-${paymentLinkId}-${Date.now()}-${random}`;
}

async function createUniqueFixedSerialNo(projectId, paymentLinkId) {
  for (let i = 0; i < 5; i += 1) {
    const serialNo = newFixedSerialNo(paymentLinkId);
    if (await validateSerialNo(projectId, serialNo)) return serialNo;
  }
  throw new Error("failed to allocate serialNo for fixed payment link");
}

/**
 * getPublicPaymentLinkDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPublicPaymentLinkDetail(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.status !== "active") return fail(res, 3004, "payment link not found");

  const project = await getProject(link.projectId);
  if (!project || project.status !== "active") return fail(res, 2001, "project not found");
  try {
    await ensureProjectScopeActive(project);
  } catch {
    return fail(res, 3004, "payment link not found");
  }
  const platformSupport = await getPlatformSupportSettings();

  return ok(res, {
    mode: "fixed",
    paymentLinkId: link.paymentLinkId,
    projectId: link.projectId,
    name: link.name,
    amount: link.amount,
    amountSun: link.amountSun,
    token: link.token,
    tokenAddress: link.tokenAddress,
    brand: link.brand,
    lang: link.lang,
    inWallet: link.inWallet,
    recipient: link.recipient,
    checkoutUrl: link.checkoutUrl || `/fixed-pay/${link.paymentLinkId}`,
    merchantSupport: {
      email: String(project.supportEmail || ""),
      telegram: String(project.supportTelegram || ""),
    },
    platformSupport,
  });
}

/**
 * postPublicPaymentLinkOrder 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postPublicPaymentLinkOrder(req, res) {
  const link = await getPaymentLink(req.params.paymentLinkId);
  if (!link || link.status !== "active") return fail(res, 3004, "payment link not found");

  const project = await getProject(link.projectId);
  if (!project || project.status !== "active") return fail(res, 2001, "project not found");
  try {
    await ensureProjectScopeActive(project);
  } catch (scopeError) {
    return fail(res, 2002, scopeError?.message || "project chain/network disabled");
  }

  const merchantOrderNo = await createUniqueFixedSerialNo(link.projectId, link.paymentLinkId);
  let selectedToken;
  try {
    selectedToken = await resolveSupportedToken({
      token: link.token,
      tokenAddress: link.tokenAddress,
      chain: link.chain,
      network: link.network,
    });
  } catch (error) {
    return fail(res, 3008, error.message || "unsupported token");
  }
  const order = await createOrder(
    {
      projectId: link.projectId,
      chain: project.chain,
      network: project.network,
      merchantOrderNo,
      amount: link.amount,
      amountSun: link.amountSun,
      token: selectedToken.code,
      tokenAddress: link.tokenAddress || "",
      tokenDecimals: Number(link.tokenDecimals || selectedToken.decimals || 0),
      redirect: link.redirect || "",
    },
    link.merchantId,
  );

  const payParams = await buildPayParams(project, {
    amount: order.amount,
    amountSun: order.amountSun,
    displayAmount: order.amount,
    merchantOrderNo: order.merchantOrderNo,
    token: link.token,
    tokenAddress: link.tokenAddress,
    tokenDecimals: selectedToken.decimals,
    recipient: link.recipient || project.recipientAddress,
    redirect: order.redirect,
    brand: link.brand || project.brandName,
    lang: link.lang || "zh",
    inWallet: Boolean(link.inWallet),
  });
  const signature = await signProjectPaymentRequest(project, payParams);
  const platformSupport = await getPlatformSupportSettings();
  const paymentRequest = {
    projectId: payParams.projectId,
    recipient: payParams.recipient,
    token: payParams.token,
    amount: payParams.amount,
    serialNo: payParams.serialNo,
    deadline: payParams.deadline,
  };
  const paymentUrl = buildPayUrl({
    ...payParams,
    signature,
    fixedLinkId: link.paymentLinkId,
    flow: "fixed",
    merchantSupportEmail: project.supportEmail || "",
    merchantSupportTelegram: project.supportTelegram || "",
    platformSupportEmail: platformSupport.supportEmail || "",
    platformSupportTelegram: platformSupport.supportTelegram || "",
  });

  return ok(res, {
    mode: "fixed",
    orderId: order.orderId,
    merchantOrderNo: order.merchantOrderNo,
    projectId: order.projectId,
    token: order.token,
    amount: order.amount,
    amountSun: order.amountSun,
    paymentRequest,
    payParams,
    signature,
    paymentUrl,
    fixedLinkId: link.paymentLinkId,
    checkoutUrl: link.checkoutUrl || `/fixed-pay/${link.paymentLinkId}`,
    merchantSupport: {
      email: String(project.supportEmail || ""),
      telegram: String(project.supportTelegram || ""),
    },
    platformSupport,
  });
}

