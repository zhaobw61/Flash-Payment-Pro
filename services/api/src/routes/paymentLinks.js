import { Router } from "express";
import {
  getPaymentLinkDetail,
  getPaymentLinkList,
  getPublicPaymentLinkDetail,
  patchPaymentLink,
  postEnablePaymentLink,
  postPublicPaymentLinkOrder,
  postDisablePaymentLink,
  postPaymentLink,
} from "../controllers/paymentLinkController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：公开查询固定金额收款链接详情（用于买家侧打开收款页）。
// 传参说明：路径参数：paymentLinkId。
router.get("/api/public/payment-links/:paymentLinkId", asyncHandler(getPublicPaymentLinkDetail));
// 接口用途：公开按固定金额收款链接创建一笔新订单（每次调用都会生成新 serialNo）。
// 传参说明：路径参数：paymentLinkId。
router.post("/api/public/payment-links/:paymentLinkId/orders", asyncHandler(postPublicPaymentLinkOrder));

router.use("/api/payment-links", asyncHandler(attachMerchant));

// 接口用途：创建固定金额支付链接。
// 传参说明：请求体：projectId/name/amount(必填)、token/redirect/brand/lang/inWallet(可选)。
router.post("/api/payment-links", asyncHandler(postPaymentLink));
// 接口用途：查询支付链接列表。
// 传参说明：查询参数：projectId/status/keyword/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/payment-links", asyncHandler(getPaymentLinkList));
// 接口用途：查询支付链接详情。
// 传参说明：路径参数：paymentLinkId。
router.get("/api/payment-links/:paymentLinkId", asyncHandler(getPaymentLinkDetail));
// 接口用途：编辑固定收款码（名称/金额/币种/回调地址）。
// 传参说明：路径参数：paymentLinkId；请求体：name/amount/token/tokenAddress/redirect(均可选)。
router.patch("/api/payment-links/:paymentLinkId", asyncHandler(patchPaymentLink));
// 接口用途：禁用支付链接。
// 传参说明：路径参数：paymentLinkId；请求体：无。
router.post("/api/payment-links/:paymentLinkId/disable", asyncHandler(postDisablePaymentLink));
// 接口用途：启用支付链接。
// 传参说明：路径参数：paymentLinkId；请求体：无。
router.post("/api/payment-links/:paymentLinkId/enable", asyncHandler(postEnablePaymentLink));
router.patch("/api/payment-links/:paymentLinkId/enable", asyncHandler(postEnablePaymentLink));

export default router;
