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
import { getProjectsByIds } from "../services/ProjectService.js";
import { createChallenge, verifyWalletSignature } from "../services/AuthService.js";
import { resolveChainNetworkScope } from "../services/ChainConfigService.js";

/**
 * getPaymentList 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentList(req, res) {
  return ok(res, await listPayments(req.query || {}, req.merchant.merchantId));
}

/**
 * getPaymentDetail 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPaymentDetail(req, res) {
  const payment = await getPayment(req.params.paymentId);
  if (!payment || payment.merchantId !== req.merchant.merchantId) return fail(res, 3005, "payment not found");
  return ok(res, payment);
}

/**
 * getPublicPaymentHistory 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getPublicPaymentHistory(req, res) {
  return fail(res, 3003, "public payment history requires signed query", {}, 403);
}

/**
 * postPublicPaymentHistoryChallenge 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postPublicPaymentHistoryChallenge(req, res) {
  const walletAddress = String(req.body?.walletAddress || "").trim();
  if (!walletAddress) return fail(res, 3001, "walletAddress is required");
  const scope = await resolveChainNetworkScope(req.body?.chain, req.body?.network, { includeInactive: false });
  return ok(res, {
    challenge: await createChallenge(walletAddress, scope.chain, scope.network, "payment_history"),
  });
}

/**
 * postSignedPaymentHistory 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postSignedPaymentHistory(req, res) {
  const walletAddress = String(req.body?.walletAddress || "").trim();
  const message = String(req.body?.message || "").trim();
  const signature = String(req.body?.signature || "").trim();
  const scope = await resolveChainNetworkScope(req.body?.chain, req.body?.network, { includeInactive: false });

  if (!walletAddress || !message || !signature) {
    return fail(res, 3001, "walletAddress/message/signature are required");
  }

  const valid = await verifyWalletSignature(
    message,
    signature,
    walletAddress,
    scope.chain,
    scope.network,
    "payment_history",
  );
  if (!valid) return fail(res, 3002, "invalid signature", {}, 401);

  const pageData = await listPublicPaymentsByPayer({
    ...(req.body || {}),
    chain: scope.chain,
    network: scope.network,
    payer: walletAddress,
  });
  const projectIds = [...new Set((pageData.items || []).map((item) => item.projectId).filter(Boolean))];
  const projects = await getProjectsByIds(projectIds);
  const projectMap = new Map(projects.filter(Boolean).map((item) => [item.projectId, item]));
  const platformSupport = await getPlatformSupportSettings();

  return ok(res, {
    chain: scope.chain,
    network: scope.network,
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

/**
 * getOrderStatus 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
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

