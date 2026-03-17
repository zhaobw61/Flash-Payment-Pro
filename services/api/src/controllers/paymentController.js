import { ok, fail } from "../utils/response.js";
import { getOrder, markOrderConfirmed } from "../services/OrderService.js";
import { createMockPayment, getPayment, listPayments } from "../services/PaymentRecordService.js";
import { getConfig, markDeliverySuccess, pushDelivery } from "../services/WebhookService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentList(req, res) {
  return ok(res, { items: listPayments(req.query || {}, req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getPaymentDetail(req, res) {
  const payment = getPayment(req.params.paymentId);
  if (!payment || payment.merchantId !== req.merchant.merchantId) return fail(res, 3005, "payment not found");
  return ok(res, payment);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getOrderStatus(req, res) {
  const order = getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");

  if (order.status === "pending") {
    markOrderConfirmed(order.orderId);
  }

  const payment = createMockPayment({ ...order, status: "confirmed" });
  const webhookConfig = getConfig(order.projectId);
  let delivery = null;

  if (webhookConfig?.enabled && webhookConfig.url) {
    delivery = pushDelivery(order.projectId, "payment.confirmed", {
      orderId: order.orderId,
      projectId: order.projectId,
      paymentId: payment.paymentId,
      amount: payment.amount,
      token: payment.token,
      txHash: payment.txHash,
    });
    delivery = markDeliverySuccess(delivery.deliveryId, 200);
  }

  return ok(res, {
    orderId: order.orderId,
    status: "confirmed",
    latestPayment: payment,
    webhookDelivery: delivery,
  });
}
