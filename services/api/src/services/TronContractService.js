import { getPayTheFlyProAbi } from "../integrations/tron/abiLoader.js";
import { getTronWeb, hasSigner } from "../integrations/tron/tronClient.js";
import { normalizeSharedPaymentRequest } from "../lib/SignatureService.js";
import { getNativeTokenProfile } from "../config/tokenOptions.js";

/**
 * 创建合约实例。
 * @param {Array<object>} abi 合约ABI。
 * @param {string} address 合约地址。
 * @returns {Promise<any>}
 */
async function getContract(abi, address) {
  const tronWeb = getTronWeb();
  return tronWeb.contract(abi, address);
}

/**
 * 调用共享合约只读方法。
 * @param {string} address 合约地址。
 * @param {string} method 方法名。
 * @param {Array<any>} [args=[]] 参数列表。
 * @returns {Promise<any>}
 */
export async function callSharedRead(address, method, args = []) {
  const contract = await getContract(getPayTheFlyProAbi(), address);
  const fn = contract?.[method];
  if (!fn) throw new Error(`shared method not found: ${method}`);
  return fn(...args).call();
}

/**
 * 调用共享合约支付方法。
 * @param {object} params 交易参数。
 * @returns {Promise<{txid: string}>}
 */
export async function sendSharedPay({
  contractAddress,
  projectId,
  recipient,
  token,
  amount,
  serialNo,
  deadline,
  signature,
  callValue,
  feeLimit,
}) {
  if (!hasSigner()) throw new Error("TRON_PRIVATE_KEY is required for state-changing contract calls");
  const normalized = normalizeSharedPaymentRequest({
    contractAddress,
    projectId,
    recipient,
    token,
    amount,
    serialNo,
    deadline,
  });

  const contract = await getContract(getPayTheFlyProAbi(), normalized.contractAddress);
  const request = {
    projectId: normalized.request.projectId,
    recipient: normalized.request.recipient,
    token: normalized.request.token,
    amount: normalized.request.amount,
    serialNo: normalized.request.serialNo,
    deadline: normalized.request.deadline,
  };
  const requestArray = [
    request.projectId,
    request.recipient,
    request.token,
    String(request.amount),
    request.serialNo,
    request.deadline,
  ];
  const sendOptions = {
    callValue:
      normalized.request.token === getNativeTokenProfile().contractAddress
        ? Number(callValue || amount || 0)
        : 0,
    feeLimit: Number(feeLimit || 100_000_000),
    shouldPollResponse: false,
  };

  let txid = "";
  if (typeof contract.pay === "function") {
    try {
      txid = await contract.pay(request, signature).send(sendOptions);
    } catch {
      txid = await contract.pay(requestArray, signature).send(sendOptions);
    }
  } else {
    const payBySignature = contract["pay((string,address,address,uint256,string,uint256),bytes)"];
    if (typeof payBySignature !== "function") {
      throw new Error("shared pay method not found in contract instance");
    }
    txid = await payBySignature(requestArray, signature).send(sendOptions);
  }

  return { txid };
}

/**
 * 查询链上交易与回执信息。
 * @param {string} txHash 交易哈希。
 * @returns {Promise<{tx: any, info: any}>}
 */
export async function getTransactionInfo(txHash) {
  const tronWeb = getTronWeb();
  const tx = await tronWeb.trx.getTransaction(txHash);
  const info = await tronWeb.trx.getTransactionInfo(txHash);
  return { tx, info };
}

/**
 * 调用共享合约任意写方法（用于提现/管理类接口）。
 * @param {object} params 交易参数。
 * @returns {Promise<{txid: string}>}
 */
export async function sendSharedMethod({
  contractAddress,
  method,
  args = [],
  callValue = 0,
  feeLimit = 100_000_000,
}) {
  if (!hasSigner()) throw new Error("TRON_PRIVATE_KEY is required for state-changing contract calls");
  if (!contractAddress) throw new Error("contractAddress is required");
  if (!method) throw new Error("method is required");

  const contract = await getContract(getPayTheFlyProAbi(), contractAddress);
  const fn = contract?.[method];
  if (typeof fn !== "function") throw new Error(`shared method not found: ${method}`);

  const txid = await fn(...args).send({
    callValue: Number(callValue || 0),
    feeLimit: Number(feeLimit || 100_000_000),
    shouldPollResponse: false,
  });
  return { txid };
}
