import { Router } from "express";
import {
  getSystemChainContracts,
  getSystemChainNetworks,
  getSystemConfig,
  getSystemScannerRuntime,
  getSystemScannerTasks,
  getSystemSupportConfig,
  getSystemTokenOptions,
} from "../controllers/systemController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：读取系统基础配置（链、钱包、监听配置等）。
// 传参说明：无。
router.get("/api/system/config", asyncHandler(getSystemConfig));
router.get("/api/system/chains", asyncHandler(getSystemChainNetworks));
router.get("/api/system/contracts", asyncHandler(getSystemChainContracts));
router.get("/api/system/scanner-tasks", asyncHandler(getSystemScannerTasks));
router.get("/api/system/scanner-runtime", asyncHandler(getSystemScannerRuntime));
router.get("/api/system/support", asyncHandler(getSystemSupportConfig));
// 接口用途：读取系统支持代币配置。
// 传参说明：查询参数 includeInactive(可选，true 时包含未启用代币)。
router.get("/api/system/tokens", asyncHandler(getSystemTokenOptions));

export default router;
