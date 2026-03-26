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

// 接口用途：公开查询收款链接详情（固定金额/可选链币金额）。
// 传参说明：路径参数：paymentLinkId。
router.get("/api/public/payment-links/:paymentLinkId", asyncHandler(getPublicPaymentLinkDetail));
// 接口用途：公开按收款链接创建一笔新订单（固定模式自动生成；灵活模式需 body 传 amount/token/projectId|chain+network）。
// 传参说明：路径参数：paymentLinkId；请求体：amount/token/tokenAddress/projectId/chain/network（灵活模式按需）。
router.post("/api/public/payment-links/:paymentLinkId/orders", asyncHandler(postPublicPaymentLinkOrder));

router.use("/api/payment-links", asyncHandler(attachMerchant));

// 接口用途：创建支付链接（fixed 固定金额；flexible 可选链币和任意金额）。
// 传参说明：请求体：projectId/name(必填)；fixed 需 amount，可选 token/tokenAddress；flexible 可选 projectIds。
router.post("/api/payment-links", asyncHandler(postPaymentLink));
// 接口用途：查询支付链接列表。
// 传参说明：查询参数：projectId/status/keyword/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/payment-links", asyncHandler(getPaymentLinkList));
// 接口用途：查询支付链接详情。
// 传参说明：路径参数：paymentLinkId。
router.get("/api/payment-links/:paymentLinkId", asyncHandler(getPaymentLinkDetail));
// 接口用途：编辑收款链接（fixed 可改金额币种；flexible 可改 projectIds/默认 projectId）。
// 传参说明：路径参数：paymentLinkId；请求体：name/amount/token/tokenAddress/projectId/projectIds/redirect(按模式可选)。
router.patch("/api/payment-links/:paymentLinkId", asyncHandler(patchPaymentLink));
// 接口用途：禁用支付链接。
// 传参说明：路径参数：paymentLinkId；请求体：无。
router.post("/api/payment-links/:paymentLinkId/disable", asyncHandler(postDisablePaymentLink));
// 接口用途：启用支付链接。
// 传参说明：路径参数：paymentLinkId；请求体：无。
router.post("/api/payment-links/:paymentLinkId/enable", asyncHandler(postEnablePaymentLink));
router.patch("/api/payment-links/:paymentLinkId/enable", asyncHandler(postEnablePaymentLink));

export default router;
