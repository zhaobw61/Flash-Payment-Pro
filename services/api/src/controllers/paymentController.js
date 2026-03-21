import { ok, fail } from "../utils/response.js";
import { getOrder } from "../services/OrderService.js";
import {
  getLatestPaymentByOrderId,
  getPayment,
  listPayments,
  listPublicPaymentsByPayer,
} from "../services/PaymentRecordService.js";
import { listDeliveries } from "../services/WebhookService.js";
import { getPlatformSupportSettings } from "../services/SystemSettingService.js";
import { getProject } from "../services/ProjectService.js";
import { createChallenge, verifyTronSignature } from "../services/AuthService.js";

export async function getPaymentList(req, res) {
  return ok(res, await listPayments(req.query || {}, req.merchant.merchantId));
}

export async function getPaymentDetail(req, res) {
  const payment = await getPayment(req.params.paymentId);
  if (!payment || payment.merchantId !== req.merchant.merchantId) return fail(res, 3005, "payment not found");
  return ok(res, payment);
}

export async function getPublicPaymentHistory(req, res) {
  const payer = String(req.query?.payer || "").trim();
  if (!payer) return fail(res, 3001, "payer is required");

  const pageData = await listPublicPaymentsByPayer(req.query || {});
  const projectIds = [...new Set((pageData.items || []).map((item) => item.projectId).filter(Boolean))];
  const projects = await Promise.all(projectIds.map((projectId) => getProject(projectId)));
  const projectMap = new Map(projects.filter(Boolean).map((item) => [item.projectId, item]));
  const platformSupport = await getPlatformSupportSettings();

  return ok(res, {
    ...pageData,
    items: (pageData.items || []).map((item) => {
      const project = projectMap.get(item.projectId);
      return {
        ...item,
        merchantSupport: {
          email: String(project?.supportEmail || ""),
          telegram: String(project?.supportTelegram || ""),
        },
        platformSupport,
      };
    }),
  });
}

export async function postPublicPaymentHistoryChallenge(req, res) {
  const walletAddress = String(req.body?.walletAddress || "").trim();
  const chain = String(req.body?.chain || "tron").trim() || "tron";
  if (!walletAddress) return fail(res, 3001, "walletAddress is required");
  return ok(res, {
    challenge: await createChallenge(walletAddress, chain, "payment_history"),
  });
}

export async function postSignedPaymentHistory(req, res) {
  const walletAddress = String(req.body?.walletAddress || "").trim();
  const message = String(req.body?.message || "").trim();
  const signature = String(req.body?.signature || "").trim();
  const chain = String(req.body?.chain || "tron").trim() || "tron";

  if (!walletAddress || !message || !signature) {
    return fail(res, 3001, "walletAddress/message/signature are required");
  }

  const valid = await verifyTronSignature(message, signature, walletAddress, "payment_history");
  if (!valid) return fail(res, 3002, "invalid signature", {}, 401);

  const pageData = await listPublicPaymentsByPayer({ ...(req.body || {}), payer: walletAddress });
  const projectIds = [...new Set((pageData.items || []).map((item) => item.projectId).filter(Boolean))];
  const projects = await Promise.all(projectIds.map((projectId) => getProject(projectId)));
  const projectMap = new Map(projects.filter(Boolean).map((item) => [item.projectId, item]));
  const platformSupport = await getPlatformSupportSettings();

  return ok(res, {
    chain,
    ...pageData,
    items: (pageData.items || []).map((item) => {
      const project = projectMap.get(item.projectId);
      return {
        ...item,
        merchantSupport: {
          email: String(project?.supportEmail || ""),
          telegram: String(project?.supportTelegram || ""),
        },
        platformSupport,
      };
    }),
  });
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
