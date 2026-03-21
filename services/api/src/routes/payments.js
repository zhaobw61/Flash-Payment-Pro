import { Router } from "express";
import {
  getOrderStatus,
  getPaymentDetail,
  getPaymentList,
  getPublicPaymentHistory,
  postPublicPaymentHistoryChallenge,
  postSignedPaymentHistory,
} from "../controllers/paymentController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { createPublicRateLimit } from "../middlewares/publicRateLimit.js";

const router = Router();
const publicPaymentHistoryRateLimit = createPublicRateLimit({ windowMs: 60_000, max: 30 });

router.get("/api/public/payments/history", publicPaymentHistoryRateLimit, asyncHandler(getPublicPaymentHistory));
router.post("/api/public/payments/history/challenge", publicPaymentHistoryRateLimit, asyncHandler(postPublicPaymentHistoryChallenge));
router.post("/api/public/payments/history/query", publicPaymentHistoryRateLimit, asyncHandler(postSignedPaymentHistory));

router.use("/api/payments", asyncHandler(attachMerchant));
router.use("/api/orders", asyncHandler(attachMerchant));

// 接口用途：查询支付记录列表。
// 传参说明：查询参数：projectId/status/txHash/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/payments", asyncHandler(getPaymentList));
// 接口用途：查询支付记录详情。
// 传参说明：路径参数：paymentId。
router.get("/api/payments/:paymentId", asyncHandler(getPaymentDetail));
// 接口用途：查询订单支付状态（并触发模拟确认流程）。
// 传参说明：路径参数：orderId。
router.get("/api/orders/:orderId/status", asyncHandler(getOrderStatus));

export default router;
