import { Router } from "express";
import { getHealth } from "../controllers/healthController.js";

const router = Router();

// 接口用途：健康检查，确认服务是否存活。
// 传参说明：无。
router.get("/health", getHealth);

export default router;
