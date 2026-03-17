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
import { signPaymentRequest } from "../lib/SignatureService.js";
import { buildPayUrl } from "../lib/UrlBuilder.js";
import { parseDisplayAmount, toSun } from "../lib/AmountService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postOrder(req, res) {
  const payload = req.body || {};
  if (!payload.projectId || !payload.merchantOrderNo || !payload.amount) {
    return fail(res, 3001, "projectId/merchantOrderNo/amount are required");
  }

  const project = await ensureProjectOwnership(payload.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");
  if (project.status !== "active") return fail(res, 2002, "project disabled");

  if (!(await validateSerialNo(payload.projectId, payload.merchantOrderNo))) {
    return fail(res, 3002, "duplicate merchantOrderNo in project");
  }

  const normalizedAmount = parseDisplayAmount(payload.amount);
  const amountSun = toSun(payload.amount);
  if (!normalizedAmount || !amountSun) return fail(res, 3006, "invalid amount");

  const order = await createOrder(
    {
      ...payload,
      amount: normalizedAmount,
      amountSun,
    },
    req.merchant.merchantId,
  );

  try {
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
    const paymentRequest = {
      projectId: payParams.projectId,
      recipient: payParams.recipient,
      token: payParams.token,
      amount: payParams.amount,
      serialNo: payParams.serialNo,
      deadline: payParams.deadline,
    };
    const paymentUrl = buildPayUrl({ ...payParams, signature });

    return ok(res, {
      ...order,
      signature,
      paymentRequest,
      payParams,
      paymentUrl,
    });
  } catch (error) {
    return fail(res, 3007, error.message || "failed to build signed pay params");
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getOrderList(req, res) {
  const { projectId } = req.query;
  return ok(res, { items: await listOrders(projectId, req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getOrderDetail(req, res) {
  const order = await getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");
  return ok(res, order);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getOrderByMerchantNo(req, res) {
  const { projectId } = req.query;
  if (!projectId) return fail(res, 3003, "projectId query is required");
  const order = await getOrderByMerchantSerialNo(projectId, req.params.merchantOrderNo, req.merchant.merchantId);
  if (!order) return fail(res, 3001, "order not found");
  return ok(res, order);
}
