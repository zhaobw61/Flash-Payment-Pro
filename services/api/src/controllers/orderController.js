import { ok, fail } from "../utils/response.js";
import {
  createOrder,
  getOrder,
  getOrderByMerchantSerialNo,
  listOrders,
  validateSerialNo,
} from "../services/OrderService.js";
import { buildPayParams } from "../services/PaymentLinkService.js";
import { ensureProjectOwnership } from "../services/ProjectService.js";
import { signPaymentRequest } from "../services/SignatureService.js";
import { buildPayUrl } from "../services/UrlBuilder.js";
import { parseDisplayAmount, toSun } from "../services/AmountService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function postOrder(req, res) {
  const payload = req.body || {};
  console.log("postOrder", payload);
  if (!payload.projectId || !payload.merchantOrderNo || !payload.amount) {
    return fail(res, 3001, "projectId/merchantOrderNo/amount are required");
  }

  const project = ensureProjectOwnership(payload.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");
  if (project.status !== "active") return fail(res, 2002, "project disabled");

  if (!validateSerialNo(payload.projectId, payload.merchantOrderNo)) {
    return fail(res, 3002, "duplicate merchantOrderNo in project");
  }

  const normalizedAmount = parseDisplayAmount(payload.amount);
  const amountSun = toSun(payload.amount);
  if (!normalizedAmount || !amountSun) return fail(res, 3006, "invalid amount");

  const order = createOrder(
    {
      ...payload,
      amount: normalizedAmount,
      amountSun,
    },
    req.merchant.merchantId,
  );

  const payParams = buildPayParams(project, {
    amount: order.amount,
    amountSun,
    merchantOrderNo: order.merchantOrderNo,
    token: order.token,
    recipient: project.recipientAddress,
    redirect: order.redirect,
    brand: project.brandName,
    lang: "zh",
    inWallet: true,
  });

  const signature = signPaymentRequest(payParams);
  const paymentUrl = buildPayUrl({ ...payParams, signature });

  return ok(res, {
    ...order,
    payParams,
    paymentUrl,
  });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrderList(req, res) {
  const { projectId } = req.query;
  return ok(res, { items: listOrders(projectId, req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrderDetail(req, res) {
  const order = getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");
  return ok(res, order);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrderByMerchantNo(req, res) {
  const { projectId } = req.query;
  if (!projectId) return fail(res, 3003, "projectId query is required");
  const order = getOrderByMerchantSerialNo(projectId, req.params.merchantOrderNo, req.merchant.merchantId);
  if (!order) return fail(res, 3001, "order not found");
  return ok(res, order);
}
