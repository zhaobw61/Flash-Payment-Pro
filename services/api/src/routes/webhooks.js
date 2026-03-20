import { Router } from "express";
import {
  getWebhookConfig,
  getWebhookDeliveries,
  patchWebhookConfig,
  postRetryWebhookDelivery,
  postTestWebhookDelivery,
  postWebhookConfig,
} from "../controllers/webhookController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

router.use("/api/projects", asyncHandler(attachMerchant));

// 接口用途：创建项目 webhook 配置。
// 传参说明：路径参数：projectId；请求体：url/secret/enabled。
router.post("/api/projects/:projectId/webhook", asyncHandler(postWebhookConfig));
// 接口用途：更新项目 webhook 配置。
// 传参说明：路径参数：projectId；请求体：url/secret/enabled（按需传）。
router.patch("/api/projects/:projectId/webhook", asyncHandler(patchWebhookConfig));
// 接口用途：查询项目 webhook 配置。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId/webhook", asyncHandler(getWebhookConfig));
// 接口用途：查询项目 webhook 投递记录列表。
// 传参说明：路径参数：projectId；query: status/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/projects/:projectId/webhook/deliveries", asyncHandler(getWebhookDeliveries));
// 接口用途：商户端手动重试指定 webhook 投递。
// 传参说明：路径参数：projectId、deliveryId；请求体：无。
router.post("/api/projects/:projectId/webhook/deliveries/:deliveryId/retry", asyncHandler(postRetryWebhookDelivery));
// 接口用途：商户端触发一次 webhook 测试投递。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/webhook/test", asyncHandler(postTestWebhookDelivery));

export default router;
