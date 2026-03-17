import { Router } from "express";
import { ok, fail } from "../utils/response.js";
import { getOrder } from "../services/OrderService.js";
import { retryDelivery } from "../services/WebhookService.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：后台审核项目，记录审核动作。
// 传参说明：路径参数：projectId；请求体：action(approve/reject，可选，默认 approve)、reason(可选)。
router.post("/admin/projects/:projectId/review", (req, res) => {
  return ok(res, {
    projectId: req.params.projectId,
    action: req.body?.action || "approve",
    reviewedAt: new Date().toISOString(),
  });
});

// 接口用途：后台审核商户，更新商户审核状态。
// 传参说明：路径参数：merchantId；请求体：action(approve/reject，可选，默认 approve)、reason(可选)。
router.post("/admin/merchants/:merchantId/review", (req, res) => {
  return ok(res, {
    merchantId: req.params.merchantId,
    action: req.body?.action || "approve",
    reviewedAt: new Date().toISOString(),
  });
});

// 接口用途：后台手动重试指定 webhook 投递任务。
// 传参说明：路径参数：deliveryId；请求体：无。
router.post("/admin/webhook/deliveries/:deliveryId/retry", asyncHandler(async (req, res) => {
  const delivery = await retryDelivery(req.params.deliveryId);
  if (!delivery) return fail(res, 4002, "delivery not found");
  return ok(res, delivery);
}));

// 接口用途：后台人工补单/补对账。
// 传参说明：路径参数：orderId；请求体：txHash(可选，用于人工指定链上交易)。
router.post("/admin/orders/:orderId/manual-reconcile", asyncHandler(async (req, res) => {
  const order = await getOrder(req.params.orderId);
  if (!order) return fail(res, 3001, "order not found");
  return ok(res, {
    orderId: order.orderId,
    action: "manual_reconcile",
    txHash: req.body?.txHash || null,
    reconciledAt: new Date().toISOString(),
  });
}));

export default router;
