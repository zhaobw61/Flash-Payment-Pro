import TronWeb from "tronweb";
import { env } from "../config/env.js";

const TRON_ZERO_ADDRESS = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
function getTokenAddress(token) {
  if (!token || token === "TRX") {
    // Tron Base58 零地址，对应 Solidity address(0)。
    return TRON_ZERO_ADDRESS;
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

  // SharedPayment 合约使用 keccak256(abi.encode(...)) 作为 payloadHash。
  return TronWeb.utils.ethersUtils.keccak256(encoded);
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function signPaymentRequest(params) {
  const privateKey = env.tronSignerPrivateKey;
  if (!privateKey) {
    throw new Error("TRON_SIGNER_PRIVATE_KEY is required for shared payment signing");
  }

  const paymentHash = buildPaymentHash(params);
  return TronWeb.Trx.signString(paymentHash.replace(/^0x/, ""), privateKey, true);
}
