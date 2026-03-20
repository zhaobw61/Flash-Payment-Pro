import { Router } from "express";
import {
  getOrderByMerchantNo,
  getOrderDetail,
  getOrderList,
  postOrder,
} from "../controllers/orderController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

router.use("/api/orders", asyncHandler(attachMerchant));

// 接口用途：创建支付订单并返回支付参数。
// 传参说明：请求体：projectId(必填)、merchantOrderNo(必填)、amount(必填)、token/redirect/expiredAt(可选)。
router.post("/api/orders", asyncHandler(postOrder));
// 接口用途：查询当前商户订单列表。
// 传参说明：查询参数：projectId/status/merchantOrderNo/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/orders", asyncHandler(getOrderList));
// 接口用途：查询订单详情。
// 传参说明：路径参数：orderId。
router.get("/api/orders/:orderId", asyncHandler(getOrderDetail));
// 接口用途：按商户订单号查询订单。
// 传参说明：路径参数：merchantOrderNo；查询参数：projectId(必填)。
router.get("/api/orders/by-merchant-order-no/:merchantOrderNo", asyncHandler(getOrderByMerchantNo));

export default router;
