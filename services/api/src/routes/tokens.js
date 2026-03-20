import { Router } from "express";
import { asyncHandler } from "../middlewares/asyncHandler.js";
import { getTokenOptions } from "../controllers/tokenController.js";

const router = Router();

// 接口用途：读取系统支持代币选项（兼容前端 /tokens/options 约定）。
// 传参说明：query: includeInactive(可选，true 时包含未启用代币)。
router.get("/api/tokens/options", asyncHandler(getTokenOptions));

export default router;
