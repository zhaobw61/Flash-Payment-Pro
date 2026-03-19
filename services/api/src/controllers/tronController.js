import { tronConfig } from "../config/tron.js";
import { ok, fail } from "../utils/response.js";
import {
  callSharedRead,
  getTransactionInfo,
  sendSharedPay,
} from "../services/TronContractService.js";
import { getListenerStatus, listScannerBatches, startListener, stopListener } from "../services/TronListenerService.js";

export function getTronConfig(req, res) {
  return ok(res, {
    chain: tronConfig.chain,
    network: tronConfig.network,
    chainId: tronConfig.chainId,
    fullHost: tronConfig.fullHost,
    sharedContractAddress: tronConfig.contracts.shared,
    listener: tronConfig.listener,
  });
}

export async function postStartListener(req, res) {
  try {
    const data = await startListener(req.body?.contractAddress);
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

export async function postStopListener(req, res) {
  try {
    const data = await stopListener();
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

export function getListener(req, res) {
  return ok(res, getListenerStatus());
}

export async function getListenerBatches(req, res) {
  try {
    const items = await listScannerBatches({
      contractAddress: req.query.contractAddress,
      limit: req.query.limit,
    });
    return ok(res, { items });
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

export async function postSharedPay(req, res) {
  try {
    const data = await sendSharedPay(req.body || {});
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

export async function getSharedSerialUsed(req, res) {
  try {
    const { contractAddress, serialNo } = req.query;
    if (!contractAddress || !serialNo) {
      return fail(res, 3001, "contractAddress and serialNo are required");
    }
    const used = await callSharedRead(contractAddress, "isPaymentSerialNoUsed", [serialNo]);
    return ok(res, { serialNo, used: Boolean(used) });
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

export async function getTxInfo(req, res) {
  try {
    const data = await getTransactionInfo(req.params.txHash);
    return ok(res, data);
  } catch (error) {
    return fail(res, 5001, error.message, {}, 500);
  }
}

