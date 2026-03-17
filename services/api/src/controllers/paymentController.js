import { ok, fail } from "../utils/response.js";
import { getOrder } from "../services/OrderService.js";
import { getLatestPaymentByOrderId, getPayment, listPayments } from "../services/PaymentRecordService.js";
import { listDeliveries } from "../services/WebhookService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getPaymentList(req, res) {
  return ok(res, { items: await listPayments(req.query || {}, req.merchant.merchantId) });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getPaymentDetail(req, res) {
  const payment = await getPayment(req.params.paymentId);
  if (!payment || payment.merchantId !== req.merchant.merchantId) return fail(res, 3005, "payment not found");
  return ok(res, payment);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getOrderStatus(req, res) {
  const order = await getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");

  const payment = await getLatestPaymentByOrderId(order.orderId);
  const deliveries = await listDeliveries(order.projectId);
  const delivery = deliveries.find((item) => item.payload?.orderId === order.orderId) || null;

  return ok(res, {
    orderId: order.orderId,
    status: order.status,
    latestPayment: payment,
    webhookDelivery: delivery,
  });
}
