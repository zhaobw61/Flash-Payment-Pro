import { getPayTheFlyProAbi, getPayTheFlyProFactoryAbi } from "../integrations/tron/abiLoader.js";
import { getTronWeb, hasSigner } from "../integrations/tron/tronClient.js";

const TRON_ZERO_ADDRESS = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
async function getContract(abi, address) {
  const tronWeb = getTronWeb();
  return tronWeb.contract(abi, address);
}

function getTokenAddress(token) {
  if (!token || token === "TRX") {
    // Tron Base58 零地址，对应 Solidity address(0)。
    return TRON_ZERO_ADDRESS;
  }
  return token;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function callSharedRead(address, method, args = []) {
  const contract = await getContract(getPayTheFlyProAbi(), address);
  const fn = contract?.[method];
  if (!fn) throw new Error(`shared method not found: ${method}`);
  return fn(...args).call();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function callFactoryRead(address, method, args = []) {
  const contract = await getContract(getPayTheFlyProFactoryAbi(), address);
  const fn = contract?.[method];
  if (!fn) throw new Error(`factory method not found: ${method}`);
  return fn(...args).call();
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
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

  const contract = await getContract(getPayTheFlyProAbi(), contractAddress);
  const request = {
    projectId,
    recipient,
    token: getTokenAddress(token),
    amount: String(amount),
    serialNo,
    deadline: Number(deadline),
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

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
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

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export async function getTransactionInfo(txHash) {
  const tronWeb = getTronWeb();
  const tx = await tronWeb.trx.getTransaction(txHash);
  const info = await tronWeb.trx.getTransactionInfo(txHash);
  return { tx, info };
}
