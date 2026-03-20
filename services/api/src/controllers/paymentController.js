import { ok, fail } from "../utils/response.js";
import { getOrder } from "../services/OrderService.js";
import { getLatestPaymentByOrderId, getPayment, listPayments } from "../services/PaymentRecordService.js";
import { listDeliveries } from "../services/WebhookService.js";

export async function getPaymentList(req, res) {
  return ok(res, await listPayments(req.query || {}, req.merchant.merchantId));
}

export async function getPaymentDetail(req, res) {
  const payment = await getPayment(req.params.paymentId);
  if (!payment || payment.merchantId !== req.merchant.merchantId) return fail(res, 3005, "payment not found");
  return ok(res, payment);
}

export async function getOrderStatus(req, res) {
  const order = await getOrder(req.params.orderId);
  if (!order || order.merchantId !== req.merchant.merchantId) return fail(res, 3001, "order not found");

  const payment = await getLatestPaymentByOrderId(order.orderId);
  const deliveryPage = await listDeliveries(order.projectId, { page: 1, pageSize: 100 });
  const delivery = (deliveryPage.items || []).find((item) => item.payload?.orderId === order.orderId) || null;

  return ok(res, {
    orderId: order.orderId,
    status: order.status,
    latestPayment: payment,
    webhookDelivery: delivery,
  });
}

