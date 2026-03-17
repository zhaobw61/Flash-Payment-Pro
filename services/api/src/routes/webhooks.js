import { Router } from "express";
import {
  getWebhookConfig,
  getWebhookDeliveries,
  patchWebhookConfig,
  postMockWebhook,
  postRetryWebhookDelivery,
  postWebhookConfig,
} from "../controllers/webhookController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";

const router = Router();

router.use(attachMerchant);

// 接口用途：创建项目 webhook 配置。
// 传参说明：路径参数：projectId；请求体：url/secret/enabled。
router.post("/api/projects/:projectId/webhook", postWebhookConfig);
// 接口用途：更新项目 webhook 配置。
// 传参说明：路径参数：projectId；请求体：url/secret/enabled（按需传）。
router.patch("/api/projects/:projectId/webhook", patchWebhookConfig);
// 接口用途：查询项目 webhook 配置。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId/webhook", getWebhookConfig);
// 接口用途：查询项目 webhook 投递记录列表。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId/webhook/deliveries", getWebhookDeliveries);
// 接口用途：商户端手动重试指定 webhook 投递。
// 传参说明：路径参数：projectId、deliveryId；请求体：无。
router.post("/api/projects/:projectId/webhook/deliveries/:deliveryId/retry", postRetryWebhookDelivery);

// 接口用途：创建模拟 webhook 投递记录（测试用）。
// 传参说明：路径参数：projectId；请求体：eventType/payload(可选)。
router.post("/api/projects/:projectId/webhook/mock-delivery", postMockWebhook);

export default router;
