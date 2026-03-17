import { Router } from "express";
import {
  getPaymentLinkDetail,
  getPaymentLinkList,
  postDisablePaymentLink,
  postPaymentLink,
} from "../controllers/paymentLinkController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

router.use(asyncHandler(attachMerchant));

// 接口用途：创建固定金额支付链接。
// 传参说明：请求体：projectId/name/amount(必填)、token/redirect/brand/lang/inWallet(可选)。
router.post("/api/payment-links", asyncHandler(postPaymentLink));
// 接口用途：查询支付链接列表。
// 传参说明：查询参数：projectId(可选，按项目筛选)。
router.get("/api/payment-links", asyncHandler(getPaymentLinkList));
// 接口用途：查询支付链接详情。
// 传参说明：路径参数：paymentLinkId。
router.get("/api/payment-links/:paymentLinkId", asyncHandler(getPaymentLinkDetail));
// 接口用途：禁用支付链接。
// 传参说明：路径参数：paymentLinkId；请求体：无。
router.post("/api/payment-links/:paymentLinkId/disable", asyncHandler(postDisablePaymentLink));

export default router;
