import { Router } from "express";
import {
  getAdminDashboard,
  getAdminMerchants,
  getAdminOrders,
  getAdminPayments,
  getAdminProjects,
  getAdminScannerBatches,
  getAdminWebhookDeliveries,
  getAdminWithdrawals,
  patchAdminMerchantProjectLimit,
  postAdminProjectDisable,
  postAdminProjectEnable,
} from "../controllers/adminController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { attachAdmin } from "../middlewares/adminAuth.js";

const router = Router();

router.use("/api/admin", asyncHandler(attachAdmin));

router.get("/api/admin/dashboard/overview", asyncHandler(getAdminDashboard));
router.get("/api/admin/merchants", asyncHandler(getAdminMerchants));
router.patch("/api/admin/merchants/:merchantId/project-limit", asyncHandler(patchAdminMerchantProjectLimit));
router.get("/api/admin/projects", asyncHandler(getAdminProjects));
router.post("/api/admin/projects/:projectId/enable", asyncHandler(postAdminProjectEnable));
router.post("/api/admin/projects/:projectId/disable", asyncHandler(postAdminProjectDisable));
router.get("/api/admin/orders", asyncHandler(getAdminOrders));
router.get("/api/admin/payments", asyncHandler(getAdminPayments));
router.get("/api/admin/settlements/withdrawals", asyncHandler(getAdminWithdrawals));
router.get("/api/admin/webhook-deliveries", asyncHandler(getAdminWebhookDeliveries));
router.get("/api/admin/scanner/batches", asyncHandler(getAdminScannerBatches));

export default router;
