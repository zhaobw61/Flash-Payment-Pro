import { Router } from "express";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import {
  getDailyReconciliationController,
  getSettlementBalancesController,
  getSettlementWithdrawals,
  postSettlementWithdraw,
} from "../controllers/settlementController.js";

const router = Router();

router.use("/api/settlements", asyncHandler(attachMerchant));
router.use("/api/reconciliation", asyncHandler(attachMerchant));

// 接口用途：查询商户可提现余额（原生币 + 代币）。
// 传参说明：query: projectId(可选)。
router.get("/api/settlements/balances", asyncHandler(getSettlementBalancesController));
// 接口用途：记录商户侧已提交的链上提现交易（不代发交易）。
// 传参说明：body: txid(必填)/projectId(可选)/token或tokenAddress(可选，默认当前链原生币)/amount或amountSun(必填)/toAddress(可选)。
router.post("/api/settlements/withdraw", asyncHandler(postSettlementWithdraw));
// 接口用途：查询提现记录。
// 传参说明：query: projectId/status/token/dateFrom/dateTo/page/pageSize(均可选)。
router.get("/api/settlements/withdrawals", asyncHandler(getSettlementWithdrawals));

// 接口用途：按日对账汇总（订单、支付、手续费、待确认）。
// 传参说明：query: projectId/dateFrom/dateTo(可选)。
router.get("/api/reconciliation/daily", asyncHandler(getDailyReconciliationController));

export default router;
