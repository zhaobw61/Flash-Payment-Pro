import { ok, fail } from "../utils/response.js";
import {
  callSharedRead,
  getTransactionInfo,
  sendSharedPay,
} from "../services/TronContractService.js";
import {
  getListenerStatus,
  getTronListenerStatus,
  listScannerBatches,
  listTronListenerStatusesByFilter,
  startListener,
  stopListener,
} from "../services/TronListenerService.js";
import { listChainContracts, resolveChainScopeByFamily } from "../services/ChainConfigService.js";

/**
 * getTronConfig 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getTronConfig(req, res) {
  const networkConfig = await resolveChainScopeByFamily("tron", {
    chain: req.query?.chain,
    network: req.query?.network,
    includeInactive: false,
  });
  const contracts = await listChainContracts({
    includeInactive: false,
    chain: "tron",
    network: networkConfig.network,
  });
  const sharedContract = contracts.find((item) => item.contractType === "shared_payment");

  return ok(res, {
    chain: networkConfig.chain,
    network: networkConfig.network,
    chainId: networkConfig.chainId,
    fullHost: networkConfig.rpcUrl,
    explorerBaseUrl: networkConfig.explorerBaseUrl,
    nativeToken: networkConfig.nativeToken,
    sharedContractAddress: String(sharedContract?.address || "").trim(),
  });
}

/**
 * postStartListener 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postStartListener(req, res) {
  try {
    const data = await startListener(req.body || {});
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

/**
 * postStopListener 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postStopListener(req, res) {
  try {
    const data = await stopListener(req.body || {});
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

/**
 * getListener 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {any}
 */
export function getListener(req, res) {
  const filter = {
    taskId: req.query?.taskId,
    taskKey: req.query?.taskKey,
    chain: req.query?.chain,
    network: req.query?.network,
    contractType: req.query?.contractType,
    contractAddress: req.query?.contractAddress,
  };
  const scopedStatus = getTronListenerStatus(filter);
  return ok(res, scopedStatus || getListenerStatus());
}

/**
 * getListenerTasks 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {any}
 */
export function getListenerTasks(req, res) {
  const filter = {
    taskId: req.query?.taskId,
    taskKey: req.query?.taskKey,
    chain: req.query?.chain,
    network: req.query?.network,
    contractType: req.query?.contractType,
    contractAddress: req.query?.contractAddress,
  };
  const items = listTronListenerStatusesByFilter(filter);
  return ok(res, {
    total: items.length,
    items,
  });
}

/**
 * getListenerBatches 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getListenerBatches(req, res) {
  try {
    const items = await listScannerBatches({
      chain: req.query.chain,
      network: req.query.network,
      contractAddress: req.query.contractAddress,
      status: req.query.status,
      recordType: req.query.recordType,
      limit: req.query.limit,
    });
    return ok(res, { items });
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

/**
 * postSharedPay 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function postSharedPay(req, res) {
  try {
    const data = await sendSharedPay({
      ...(req.body || {}),
      chain: req.body?.chain || req.query?.chain,
      network: req.body?.network || req.query?.network,
    });
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

/**
 * getSharedSerialUsed 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getSharedSerialUsed(req, res) {
  try {
    const { contractAddress, serialNo } = req.query;
    if (!serialNo) {
      return fail(res, 3001, "serialNo is required");
    }
    const used = await callSharedRead({
      chain: req.query?.chain,
      network: req.query?.network,
      contractAddress,
      method: "isPaymentSerialNoUsed",
      args: [serialNo],
    });
    return ok(res, { serialNo, used: Boolean(used) });
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

/**
 * getTxInfo 接口函数。
 * @param {any} req
 * @param {any} res
 * @returns {Promise<any>}
 */
export async function getTxInfo(req, res) {
  try {
    const data = await getTransactionInfo(req.params.txHash, {
      chain: req.query?.chain,
      network: req.query?.network,
    });
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

