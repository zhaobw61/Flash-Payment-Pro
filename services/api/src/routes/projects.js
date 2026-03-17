import { Router } from "express";
import {
  getCredentialStatus,
  getProjectDetail,
  getProjectList,
  patchProject,
  postCreateCredential,
  postDisableProject,
  postProject,
  postRotateCredential,
} from "../controllers/projectController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";

const router = Router();

router.use(attachMerchant);

// 接口用途：创建商户项目。
// 传参说明：请求体：name(必填)、mode/chain/network/webhookUrl/feeRate/brandName/signerAddress(可选)。
router.post("/api/projects", postProject);
// 接口用途：查询当前商户项目列表。
// 传参说明：无。
router.get("/api/projects", getProjectList);
// 接口用途：查询项目详情。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId", getProjectDetail);
// 接口用途：更新项目配置。
// 传参说明：路径参数：projectId；请求体：可更新字段（如 name/feeRate/webhookUrl/brandName 等）。
router.patch("/api/projects/:projectId", patchProject);
// 接口用途：禁用项目。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/disable", postDisableProject);

// 接口用途：创建项目 API 凭证。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/credentials", postCreateCredential);
// 接口用途：轮换项目 API 凭证。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/credentials/rotate", postRotateCredential);
// 接口用途：查询项目 API 凭证状态。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId/credentials", getCredentialStatus);

export default router;
