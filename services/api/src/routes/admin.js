import { Router } from "express";
import {
  getAdminDashboard,
  getAdminAuditLogs,
  getAdminMerchantDetail,
  getAdminMerchants,
  getAdminOrders,
  getAdminPaymentLinks,
  getAdminPayments,
  getAdminPlatformSupport,
  getAdminSystemNetworks,
  getAdminProjects,
  getAdminScannerBatches,
  getAdminTokenOptions,
  getAdminSystemContracts,
  getAdminWebhookDeliveries,
  getAdminWithdrawals,
  postAdminWithdrawalRecord,
  postAdminMerchantDisable,
  postAdminMerchantEnable,
  postAdminWebhookDeliveryRetry,
  patchAdminMerchantProjectLimit,
  patchAdminMerchantTier,
  patchAdminPlatformSupport,
  patchAdminSystemNetwork,
  patchAdminTokenOption,
  patchAdminSystemContract,
  postAdminMerchantResetCreateRate,
  postAdminProjectDisable,
  postAdminProjectEnable,
  postAdminPaymentLinkDisable,
  postAdminPaymentLinkEnable,
} from "../controllers/adminController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { attachAdmin } from "../middlewares/adminAuth.js";

const router = Router();

router.use("/api/admin", asyncHandler(attachAdmin));

router.get("/api/admin/dashboard/overview", asyncHandler(getAdminDashboard));
router.get("/api/admin/merchants", asyncHandler(getAdminMerchants));
router.get("/api/admin/merchants/:merchantId", asyncHandler(getAdminMerchantDetail));
router.patch("/api/admin/merchants/:merchantId/project-limit", asyncHandler(patchAdminMerchantProjectLimit));
router.patch("/api/admin/merchants/:merchantId/tier", asyncHandler(patchAdminMerchantTier));
router.post("/api/admin/merchants/:merchantId/reset-create-rate", asyncHandler(postAdminMerchantResetCreateRate));
router.post("/api/admin/merchants/:merchantId/enable", asyncHandler(postAdminMerchantEnable));
router.post("/api/admin/merchants/:merchantId/disable", asyncHandler(postAdminMerchantDisable));
router.get("/api/admin/projects", asyncHandler(getAdminProjects));
router.post("/api/admin/projects/:projectId/enable", asyncHandler(postAdminProjectEnable));
router.post("/api/admin/projects/:projectId/disable", asyncHandler(postAdminProjectDisable));
router.get("/api/admin/payment-links", asyncHandler(getAdminPaymentLinks));
router.post("/api/admin/payment-links/:paymentLinkId/enable", asyncHandler(postAdminPaymentLinkEnable));
router.post("/api/admin/payment-links/:paymentLinkId/disable", asyncHandler(postAdminPaymentLinkDisable));
router.get("/api/admin/orders", asyncHandler(getAdminOrders));
router.get("/api/admin/payments", asyncHandler(getAdminPayments));
router.get("/api/admin/system/support", asyncHandler(getAdminPlatformSupport));
router.patch("/api/admin/system/support", asyncHandler(patchAdminPlatformSupport));
router.get("/api/admin/system/networks", asyncHandler(getAdminSystemNetworks));
router.patch("/api/admin/system/networks", asyncHandler(patchAdminSystemNetwork));
router.get("/api/admin/system/contracts", asyncHandler(getAdminSystemContracts));
router.patch("/api/admin/system/contracts", asyncHandler(patchAdminSystemContract));
router.get("/api/admin/settlements/withdrawals", asyncHandler(getAdminWithdrawals));
router.post("/api/admin/settlements/withdrawals", asyncHandler(postAdminWithdrawalRecord));
router.get("/api/admin/webhook-deliveries", asyncHandler(getAdminWebhookDeliveries));
router.post("/api/admin/webhook-deliveries/:deliveryId/retry", asyncHandler(postAdminWebhookDeliveryRetry));
router.get("/api/admin/scanner/batches", asyncHandler(getAdminScannerBatches));
router.get("/api/admin/tokens", asyncHandler(getAdminTokenOptions));
router.patch("/api/admin/tokens/:code", asyncHandler(patchAdminTokenOption));
router.get("/api/admin/audit-logs", asyncHandler(getAdminAuditLogs));

export default router;
