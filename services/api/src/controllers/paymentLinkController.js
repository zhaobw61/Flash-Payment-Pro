import { ok, fail } from "../utils/response.js";
import {
  createFixedPriceLink,
  disablePaymentLink,
  getPaymentLink,
  listPaymentLinks,
} from "../services/PaymentLinkService.js";
import { ensureProjectOwnership } from "../services/ProjectService.js";
import { parseDisplayAmount, toSun } from "../services/AmountService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function postPaymentLink(req, res) {
  const payload = req.body || {};
  if (!payload.projectId || !payload.name || !payload.amount) {
    return fail(res, 3004, "projectId/name/amount are required");
  }

  const project = ensureProjectOwnership(payload.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");

  const amount = parseDisplayAmount(payload.amount);
  if (!amount) return fail(res, 3006, "invalid amount");
  const amountSun = toSun(payload.amount);
  if (!amountSun) return fail(res, 3006, "invalid amount");

  return ok(res, createFixedPriceLink({ ...payload, amount, amountSun }, project, req.merchant.merchantId));
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentLinkList(req, res) {
  return ok(res, { items: listPaymentLinks(req.query.projectId, req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentLinkDetail(req, res) {
  const link = getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, link);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function postDisablePaymentLink(req, res) {
  const link = getPaymentLink(req.params.paymentLinkId);
  if (!link || link.merchantId !== req.merchant.merchantId) return fail(res, 3004, "payment link not found");
  return ok(res, disablePaymentLink(req.params.paymentLinkId));
}
