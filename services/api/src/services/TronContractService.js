import { getPayTheFlyProAbi, getPayTheFlyProFactoryAbi } from "../integrations/tron/abiLoader.js";
import { getTronWeb, hasSigner } from "../integrations/tron/tronClient.js";
import { normalizeSharedPaymentRequest } from "../lib/SignatureService.js";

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
 * 调用工厂合约只读方法。
 * @param {string} address 合约地址。
 * @param {string} method 方法名。
 * @param {Array<any>} [args=[]] 参数列表。
 * @returns {Promise<any>}
 */
export async function callFactoryRead(address, method, args = []) {
  const contract = await getContract(getPayTheFlyProFactoryAbi(), address);
  const fn = contract?.[method];
  if (!fn) throw new Error(`factory method not found: ${method}`);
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

  const txid = await contract
    .pay(request, signature)
    .send({
      callValue: Number(callValue || amount || 0),
      feeLimit: Number(feeLimit || 100_000_000),
      shouldPollResponse: false,
    });

  return { txid };
}

/**
 * 调用工厂合约创建项目。
 * @param {object} params 交易参数。
 * @returns {Promise<{txid: string}>}
 */
export async function sendFactoryCreateProject({
  factoryAddress,
  projectId,
  name,
  admin,
  signer,
  feeLimit,
}) {
  if (!hasSigner()) throw new Error("TRON_PRIVATE_KEY is required for state-changing contract calls");

  const contract = await getContract(getPayTheFlyProFactoryAbi(), factoryAddress);
  const txid = await contract
    .createProject(projectId, name, admin, signer)
    .send({
      feeLimit: Number(feeLimit || 200_000_000),
      shouldPollResponse: false,
    });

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
