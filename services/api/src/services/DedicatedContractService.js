import { getState } from "../models/store.js";

if (!getState().deployments) {
  getState().deployments = new Map();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function deployProjectContract(project) {
  // 步骤1：根据项目 ID 生成一个模拟合约地址（当前为占位实现）。
  const contractAddress = `T${project.projectId.slice(-20)}`;

  // 步骤2：组装部署记录。
  const deployment = {
    projectId: project.projectId,
    contractAddress,
    status: "deployed",
    network: "nile",
    deployedAt: new Date().toISOString(),
  };

  // 步骤3：写入部署索引并返回。
  getState().deployments.set(project.projectId, deployment);
  return deployment;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function bindProjectContract(projectId, contractAddress) {
  // 步骤1：读取历史部署记录（可能不存在）。
  const deployment = getState().deployments.get(projectId);

  // 步骤2：合并新地址并标记为已绑定。
  const updated = {
    ...(deployment || { projectId }),
    contractAddress,
    status: "bound",
    updatedAt: new Date().toISOString(),
  };

  // 步骤3：写回部署索引并返回。
  getState().deployments.set(projectId, updated);
  return updated;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getProjectContract(projectId) {
  // 步骤1：按项目 ID 查询部署信息，不存在返回 null。
  return getState().deployments.get(projectId) || null;
}
