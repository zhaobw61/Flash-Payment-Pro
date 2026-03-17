import TronWeb from "tronweb";
import { env } from "../config/env.js";

const TRON_CHAIN_ID = "3448148188";

function nativeTokenAddress() {
  // Tron address(0) 的 Base58 表达，按需动态转换，避免业务层维护固定常量。
  return TronWeb.address.fromHex("410000000000000000000000000000000000000000");
}

function asRequiredString(value, field) {
  const text = String(value ?? "").trim();
  if (!text) throw new Error(`${field} is required`);
  return text;
}

function asPositiveInteger(value, field) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) throw new Error(`${field} must be a positive integer string`);
  if (text === "0") throw new Error(`${field} must be greater than 0`);
  return text;
}

function asUnixSeconds(value, field) {
  const text = String(value ?? "").trim();
  if (!/^\d+$/.test(text)) throw new Error(`${field} must be a unix timestamp in seconds`);
  const seconds = Number(text);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`${field} must be greater than 0`);
  return seconds;
}

function normalizeTokenAddress(token) {
  const input = String(token ?? "").trim();
  if (!input || input === "TRX") {
    return nativeTokenAddress();
  }
  if (!TronWeb.isAddress(input)) {
    throw new Error("token must be TRX or a valid Tron address");
  }
  return input;
}

function assertAddress(value, field) {
  if (!TronWeb.isAddress(value)) {
    throw new Error(`${field} must be a valid Tron address`);
  }
}

// 统一构建 SharedPayment.pay 的 request 参数，保证下单输出与签名输入一致。
export function normalizeSharedPaymentRequest(params = {}) {
  const request = {
    projectId: asRequiredString(params.projectId, "projectId"),
    recipient: asRequiredString(params.recipient, "recipient"),
    token: normalizeTokenAddress(params.token),
    amount: asPositiveInteger(params.amount, "amount"),
    serialNo: asRequiredString(params.serialNo, "serialNo"),
    deadline: asUnixSeconds(params.deadline, "deadline"),
  };

  assertAddress(request.recipient, "recipient");

  const contractAddress = asRequiredString(params.contractAddress, "contractAddress");
  assertAddress(contractAddress, "contractAddress");

  return {
    chainId: TRON_CHAIN_ID,
    contractAddress,
    request,
  };
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function buildPaymentHash(params) {
  const normalized = normalizeSharedPaymentRequest(params);
  const { contractAddress, request } = normalized;

  const encoded = TronWeb.utils.abi.encodeParams(
    ["address", "string", "address", "address", "uint256", "string", "uint256"],
    [
      contractAddress,
      request.projectId,
      request.recipient,
      request.token,
      request.amount,
      request.serialNo,
      String(request.deadline),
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
