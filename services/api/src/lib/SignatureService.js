import TronWeb from "tronweb";
import { env } from "../config/env.js";
import { getNativeTokenProfile, loadTokenOptionsConfig } from "../config/tokenOptions.js";

const TRON_CHAIN_ID = "3448148188";

function nativeTokenAddress() {
  return getNativeTokenProfile().contractAddress;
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

function resolveTokenAddressByCode(value) {
  const input = inputUpper(String(value || "").trim());
  if (!input) return "";
  const config = loadTokenOptionsConfig();
  const hit = (config.defaultTokens || []).find((item) => {
    const code = inputUpper(item?.code);
    const symbol = inputUpper(item?.symbol);
    return input === code || input === symbol;
  });
  return String(hit?.contractAddress || "").trim();
}

function normalizeTokenAddress(token, tokenAddress) {
  const native = getNativeTokenProfile();
  const input = String(token ?? "").trim();
  const inputAddress = String(tokenAddress ?? "").trim();
  const inputLower = input.toLowerCase();
  const inputAddressLower = inputAddress.toLowerCase();
  if (!input || inputUpper(input) === native.code || inputUpper(input) === native.symbol) {
    return nativeTokenAddress();
  }
  if (native.aliases.map((item) => String(item || "").toLowerCase()).includes(inputLower)) {
    return nativeTokenAddress();
  }
  if (native.aliases.map((item) => String(item || "").toLowerCase()).includes(inputAddressLower)) {
    return nativeTokenAddress();
  }
  const configuredByCode = resolveTokenAddressByCode(input) || resolveTokenAddressByCode(inputAddress);
  if (configuredByCode && isValidTronAddress(configuredByCode)) {
    return normalizeTronAddress(configuredByCode);
  }
  if (!isValidTronAddress(input)) {
    if (isValidTronAddress(inputAddress)) {
      return normalizeTronAddress(inputAddress);
    }
    throw new Error("token must be TRX/token code or a valid Tron address");
  }
  return normalizeTronAddress(input);
}

function inputUpper(value) {
  return String(value || "").toUpperCase();
}

function assertAddress(value, field) {
  if (!isValidTronAddress(value)) {
    throw new Error(`${field} must be a valid Tron address`);
  }
}

function isValidTronAddress(value) {
  const input = String(value || "").trim();
  if (!input) return false;

  if (typeof TronWeb?.utils?.address?.isAddress === "function") {
    return TronWeb.utils.address.isAddress(input);
  }

  return false;
}

function normalizeTronAddress(value) {
  const input = String(value || "").trim();
  if (!input) return input;
  if (!isValidTronAddress(input)) return input;

  const lower = input.toLowerCase();
  if (lower.startsWith("41") || lower.startsWith("0x")) {
    return TronWeb.utils.address.fromHex(input);
  }
  return input;
}

// 统一构建 SharedPayment.pay 的 request 参数，保证下单输出与签名输入一致。
export function normalizeSharedPaymentRequest(params = {}) {
  const request = {
    projectId: asRequiredString(params.projectId, "projectId"),
    recipient: normalizeTronAddress(asRequiredString(params.recipient, "recipient")),
    token: normalizeTokenAddress(params.token, params.tokenAddress),
    amount: asPositiveInteger(params.amount, "amount"),
    serialNo: asRequiredString(params.serialNo, "serialNo"),
    deadline: asUnixSeconds(params.deadline, "deadline"),
  };

  assertAddress(request.recipient, "recipient");

  const contractAddress = normalizeTronAddress(asRequiredString(params.contractAddress, "contractAddress"));
  assertAddress(contractAddress, "contractAddress");

  return {
    chainId: TRON_CHAIN_ID,
    contractAddress,
    request,
  };
}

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

export function signPaymentRequest(params) {
  const privateKey = env.tronSignerPrivateKey;
  if (!privateKey) {
    throw new Error("TRON_SIGNER_PRIVATE_KEY is required for shared payment signing");
  }

  const paymentHash = buildPaymentHash(params);
  return TronWeb.Trx.signString(paymentHash.replace(/^0x/, ""), privateKey, true);
}
