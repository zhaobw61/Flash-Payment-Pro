import { ok, fail } from "../utils/response.js";
import { ensureProjectOwnership, updateProject } from "../services/ProjectService.js";
import {
  bindProjectContract,
  deployProjectContract,
  getProjectContract,
} from "../services/DedicatedContractService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postDeployProjectContract(req, res) {
  const project = await ensureProjectOwnership(req.params.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");
  if (project.mode !== "dedicated") return fail(res, 2005, "project is not dedicated mode");

  // 先执行部署，再把链上地址回写到项目配置与部署索引。
  const deployment = await deployProjectContract(project);
  await updateProject(project.projectId, { contractAddress: deployment.contractAddress });
  await bindProjectContract(project.projectId, deployment.contractAddress);
  return ok(res, deployment);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getDeployStatus(req, res) {
  const project = await ensureProjectOwnership(req.params.projectId, req.merchant.merchantId);
  if (project === null) return fail(res, 2001, "project not found");
  if (project === false) return fail(res, 2004, "project is not owned by current merchant");

  const deployment = await getProjectContract(req.params.projectId);
  if (!deployment) return fail(res, 5002, "deployment not found");
  return ok(res, deployment);
}
