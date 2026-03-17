import { tronConfig } from "../config/tron.js";
import { ok, fail } from "../utils/response.js";
import {
  callFactoryRead,
  callSharedRead,
  getTransactionInfo,
  sendFactoryCreateProject,
  sendSharedPay,
} from "../services/TronContractService.js";
import { getListenerStatus, startListener, stopListener } from "../services/TronListenerService.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getTronConfig(req, res) {
  return ok(res, {
    chain: tronConfig.chain,
    network: tronConfig.network,
    chainId: tronConfig.chainId,
    fullHost: tronConfig.fullHost,
    sharedContractAddress: tronConfig.contracts.shared,
    factoryContractAddress: tronConfig.contracts.factory,
    listener: tronConfig.listener,
  });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postStartListener(req, res) {
  try {
    const data = await startListener(req.body?.contractAddress);
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postStopListener(req, res) {
  try {
    const data = await stopListener();
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getListener(req, res) {
  return ok(res, getListenerStatus());
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postSharedPay(req, res) {
  try {
    const data = await sendSharedPay(req.body || {});
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function postFactoryCreateProject(req, res) {
  try {
    const data = await sendFactoryCreateProject(req.body || {});
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getFactoryProject(req, res) {
  try {
    const { factoryAddress, projectId } = req.query;
    if (!factoryAddress || !projectId) {
      return fail(res, 3001, "factoryAddress and projectId are required");
    }
    const address = await callFactoryRead(factoryAddress, "getProject", [projectId]);
    return ok(res, { projectId, projectAddress: address });
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getSharedSerialUsed(req, res) {
  try {
    const { contractAddress, serialNo } = req.query;
    if (!contractAddress || !serialNo) {
      return fail(res, 3001, "contractAddress and serialNo are required");
    }
    const used = await callSharedRead(contractAddress, "isPaymentSerialNoUsed", [serialNo]);
    return ok(res, { serialNo, used: Boolean(used) });
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getTxInfo(req, res) {
  try {
    const data = await getTransactionInfo(req.params.txHash);
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message);
  }
}
