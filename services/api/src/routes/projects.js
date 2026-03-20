import { Router } from "express";
import {
  getCredentialStatus,
  getProjectDetail,
  getProjectList,
  patchProject,
  postEnableProject,
  postCreateCredential,
  postDisableProject,
  postProject,
  postRotateCredential,
} from "../controllers/projectController.js";
import { attachMerchant } from "../middlewares/merchantAuth.js";
import { asyncHandler } from "../middlewares/asyncHandler.js";

const router = Router();

router.use("/api/projects", asyncHandler(attachMerchant));

// 接口用途：创建商户项目。
// 传参说明：请求体：name(必填)、mode/chain/network/webhookUrl/feeRate/brandName/signerAddress(可选)。
router.post("/api/projects", asyncHandler(postProject));
// 接口用途：查询当前商户项目列表。
// 传参说明：query: page/pageSize/status/keyword(可选)。
router.get("/api/projects", asyncHandler(getProjectList));
// 接口用途：查询项目详情。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId", asyncHandler(getProjectDetail));
// 接口用途：更新项目配置。
// 传参说明：路径参数：projectId；请求体：可更新字段（如 name/feeRate/webhookUrl/brandName 等）。
router.patch("/api/projects/:projectId", asyncHandler(patchProject));
// 接口用途：禁用项目。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/disable", asyncHandler(postDisableProject));
// 接口用途：启用项目。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/enable", asyncHandler(postEnableProject));
router.patch("/api/projects/:projectId/enable", asyncHandler(postEnableProject));

// 接口用途：创建项目 API 凭证。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/credentials", asyncHandler(postCreateCredential));
// 接口用途：轮换项目 API 凭证。
// 传参说明：路径参数：projectId；请求体：无。
router.post("/api/projects/:projectId/credentials/rotate", asyncHandler(postRotateCredential));
// 接口用途：查询项目 API 凭证状态。
// 传参说明：路径参数：projectId。
router.get("/api/projects/:projectId/credentials", asyncHandler(getCredentialStatus));

export default router;
