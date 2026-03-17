import { Router } from "express";
import { getSystemConfig } from "../controllers/systemController.js";

const router = Router();

// 接口用途：读取系统基础配置（链、钱包、监听配置等）。
// 传参说明：无。
router.get("/api/system/config", getSystemConfig);

export default router;
