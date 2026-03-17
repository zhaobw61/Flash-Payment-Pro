import TronWeb from "tronweb";
import { env } from "../config/env.js";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function getTokenAddress(token) {
  if (!token || token === "TRX") {
    return "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
  }
  return token;
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function buildPaymentHash(params) {
  if (!params.contractAddress) throw new Error("contractAddress is required for shared payment signing");
  if (!params.projectId || !params.recipient || !params.amount || !params.serialNo || !params.deadline) {
    throw new Error("projectId/recipient/amount/serialNo/deadline are required for shared payment signing");
  }

  const encoded = TronWeb.utils.abi.encodeParams(
    ["address", "string", "address", "address", "uint256", "string", "uint256"],
    [
      params.contractAddress,
      params.projectId,
      params.recipient,
      getTokenAddress(params.token),
      String(params.amount),
      params.serialNo,
      String(params.deadline),
    ],
  );

  return TronWeb.sha3(encoded, false);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function signPaymentRequest(params) {
  const privateKey = env.tronSignerPrivateKey;
  if (!privateKey) {
    throw new Error("TRON_SIGNER_PRIVATE_KEY is required for shared payment signing");
  }

  const paymentHash = buildPaymentHash(params);
  return TronWeb.Trx.signString(paymentHash, privateKey, true);
}
