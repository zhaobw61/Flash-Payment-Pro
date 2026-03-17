import { DeploymentModel } from "../models/index.js";

/**
 * 部署项目独立合约（占位实现）。
 * @param {object} project 项目信息。
 * @returns {Promise<object>}
 */
export async function deployProjectContract(project) {
  const contractAddress = `T${project.projectId.slice(-20)}`;
  const deployment = {
    projectId: project.projectId,
    contractAddress,
    status: "deployed",
    network: "nile",
    deployedAt: new Date().toISOString(),
  };
  await DeploymentModel.updateOne({ projectId: project.projectId }, { $set: deployment }, { upsert: true }).exec();
  return deployment;
}

/**
 * 绑定项目合约地址。
 * @param {string} projectId 项目ID。
 * @param {string} contractAddress 合约地址。
 * @returns {Promise<object|null>}
 */
export async function bindProjectContract(projectId, contractAddress) {
  const updated = {
    projectId,
    contractAddress,
    status: "bound",
    updatedAt: new Date().toISOString(),
  };
  await DeploymentModel.updateOne({ projectId }, { $set: updated }, { upsert: true }).exec();
  return DeploymentModel.findOne({ projectId }).lean().exec();
}

/**
 * 查询项目部署/绑定状态。
 * @param {string} projectId 项目ID。
 * @returns {Promise<object|null>}
 */
export async function getProjectContract(projectId) {
  return DeploymentModel.findOne({ projectId }).lean().exec();
}
