import { Router } from "express";
import { getSystemConfig, getSystemSupportConfig, getSystemTokenOptions } from "../controllers/systemController.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

// 接口用途：读取系统基础配置（链、钱包、监听配置等）。
// 传参说明：无。
router.get("/api/system/config", asyncHandler(getSystemConfig));
router.get("/api/system/support", asyncHandler(getSystemSupportConfig));
// 接口用途：读取系统支持代币配置。
// 传参说明：查询参数 includeInactive(可选，true 时包含未启用代币)。
router.get("/api/system/tokens", asyncHandler(getSystemTokenOptions));

export default router;
