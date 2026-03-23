import { ok, fail } from "../utils/response.js";
import {
  createOrder,
  getOrder,
  getOrderByMerchantSerialNo,
  listOrders,
  validateSerialNo,
} from "../services/OrderService.js";
import { buildPayParams } from "../services/PaymentLinkService.js";
import { ensureProjectOwnership, ensureProjectScopeActive } from "../services/ProjectService.js";
import { signProjectPaymentRequest } from "../lib/SignatureService.js";
import { buildPayUrl } from "../lib/UrlBuilder.js";
import { parseDisplayAmount, toSun } from "../lib/AmountService.js";
import { error, errorMeta, info, warn } from "../utils/logger.js";
import { resolveSupportedToken } from "../services/TokenService.js";
import { getPlatformSupportSettings } from "../services/SystemSettingService.js";

/**
 * postOrder 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postOrder(req, res) {
  const payload = req.body || {};
  const traceId = req.traceId || "";

  info("order.create", "create order request received", {
    traceId,
    merchantId: req.merchant?.merchantId,
    projectId: payload.projectId,
    merchantOrderNo: payload.merchantOrderNo,
    amount: payload.amount,
  });

  if (!payload.projectId || !payload.merchantOrderNo || !payload.amount) {
    warn("order.create", "required params missing", { traceId });
    return fail(res, 3001, "projectId/merchantOrderNo/amount are required");
  }

  const project = await ensureProjectOwnership(payload.projectId, req.merchant.merchantId);
  if (project === null) {
    warn("order.create", "project not found", { traceId, projectId: payload.projectId });
    return fail(res, 2001, "project not found");
  }
  if (project === false) {
    warn("order.create", "project ownership mismatch", { traceId, projectId: payload.projectId });
    return fail(res, 2004, "project is not owned by current merchant");
  }
  if (project.status !== "active") {
    warn("order.create", "project is disabled", { traceId, projectId: payload.projectId });
    return fail(res, 2002, "project disabled");
  }
  try {
    await ensureProjectScopeActive(project);
  } catch (scopeError) {
    warn("order.create", "project chain/network disabled", {
      traceId,
      projectId: payload.projectId,
      chain: project.chain,
      network: project.network,
      error: scopeError?.message || "",
    });
    return fail(res, 2002, scopeError?.message || "project chain/network disabled");
  }

  if (!(await validateSerialNo(payload.projectId, payload.merchantOrderNo))) {
    warn("order.create", "duplicate merchantOrderNo", {
      traceId,
      projectId: payload.projectId,
      merchantOrderNo: payload.merchantOrderNo,
    });
    return fail(res, 3002, "duplicate merchantOrderNo in project");
  }

  let selectedToken;
  try {
    selectedToken = await resolveSupportedToken({
      token: payload.token,
      tokenAddress: payload.tokenAddress,
      chain: project.chain,
      network: project.network,
    });
  } catch (err) {
    warn("order.create", "unsupported token", { traceId, token: payload.token, tokenAddress: payload.tokenAddress });
    return fail(res, 3008, err.message || "unsupported token");
  }

  const normalizedAmount = parseDisplayAmount(payload.amount, selectedToken.decimals);
  const amountSun = toSun(payload.amount, selectedToken.decimals);
  if (!normalizedAmount || !amountSun) {
    warn("order.create", "invalid amount", {
      traceId,
      amount: payload.amount,
      token: selectedToken.code,
      decimals: selectedToken.decimals,
    });
    return fail(res, 3006, "invalid amount");
  }

  const order = await createOrder(
    {
      ...payload,
      chain: project.chain,
      network: project.network,
      amount: normalizedAmount,
      amountSun,
      token: selectedToken.code,
      tokenAddress: selectedToken.contractAddress,
      tokenDecimals: selectedToken.decimals,
    },
    req.merchant.merchantId,
  );

  try {
    const platformSupport = await getPlatformSupportSettings();
    const payParams = await buildPayParams(project, {
      amount: order.amount,
      amountSun,
      displayAmount: order.amount,
      merchantOrderNo: order.merchantOrderNo,
      token: order.token,
      tokenAddress: selectedToken.contractAddress,
      tokenDecimals: selectedToken.decimals,
      recipient: project.recipientAddress,
      redirect: order.redirect,
      brand: project.brandName,
      lang: "zh",
      inWallet: true,
    });

    const signature = await signProjectPaymentRequest(project, payParams);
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
      flow: "order",
      merchantSupportEmail: project.supportEmail || "",
      merchantSupportTelegram: project.supportTelegram || "",
      platformSupportEmail: platformSupport.supportEmail || "",
      platformSupportTelegram: platformSupport.supportTelegram || "",
    });
    info("order.create", "order created", {
      traceId,
      orderId: order.orderId,
      projectId: order.projectId,
      merchantOrderNo: order.merchantOrderNo,
      amount: order.amount,
      token: order.token,
    });

    return ok(res, {
      mode: "order",
      ...order,
      signature,
      paymentRequest,
      payParams,
      paymentUrl,
      merchantSupport: {
        email: project.supportEmail || "",
        telegram: project.supportTelegram || "",
      },
      platformSupport,
    });
  } catch (err) {
    error("order.create", "failed to build signed pay params", errorMeta(err, { traceId, orderId: order.orderId }));
    return fail(res, 3007, err.message || "failed to build signed pay params");
  }
}

/**
 * getOrderList 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getOrderList(req, res) {
  return ok(res, await listOrders(req.query || {}, req.merchant.merchantId));
}

/**
 * getOrderDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getOrderDetail(req, res) {
  const order = await getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");
  return ok(res, order);
}

/**
 * getOrderByMerchantNo 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getOrderByMerchantNo(req, res) {
  const { projectId } = req.query;
  if (!projectId) return fail(res, 3003, "projectId query is required");
  const order = await getOrderByMerchantSerialNo(projectId, req.params.merchantOrderNo, req.merchant.merchantId);
  if (!order) return fail(res, 3001, "order not found");
  return ok(res, order);
}

