import { Router } from "express";
import { getDeployStatus, postDeployProjectContract } from "../controllers/deployController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";

const router = Router();

router.use(attachMerchant);

// 接口用途：触发 VIP 项目独立合约部署。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/deploy-contract", postDeployProjectContract);
// 接口用途：查询项目独立合约部署状态。
// 传参说明：路径参数：projectId；查询参数：无；请求体：无。
router.get("/api/projects/:projectId/deploy-contract", getDeployStatus);

export default router;
