import TronWeb from "tronweb";
import { createPaymentAdapter } from "../adapters/index.js";
import { getChainNetworkConfig } from "../services/ChainConfigService.js";

const TRON_NATIVE_BASE58 = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
const TRON_NATIVE_HEX = "410000000000000000000000000000000000000000";
const EVM_NATIVE_ZERO = "0x0000000000000000000000000000000000000000";

function isNativeTokenAlias(value) {
  const input = String(value || "").trim().toLowerCase();
  if (!input) return false;
  return [TRON_NATIVE_BASE58, TRON_NATIVE_HEX, EVM_NATIVE_ZERO, "trx"].includes(input);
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

function normalizeTokenAddress(token, tokenAddress) {
  const input = String(token ?? "").trim();
  const inputAddress = String(tokenAddress ?? "").trim();
  if (!input && !inputAddress) {
    return TRON_NATIVE_BASE58;
  }
  if (isNativeTokenAlias(input) || isNativeTokenAlias(inputAddress)) {
    return TRON_NATIVE_BASE58;
  }
  if (isValidTronAddress(inputAddress)) {
    return normalizeTronAddress(inputAddress);
  }
  if (isValidTronAddress(input)) {
    return normalizeTronAddress(input);
  }
  throw new Error("token must be native token alias or a valid Tron token address");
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
    chainId: String(params.chainId || "").trim(),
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

export function signPaymentRequest(params, options = {}) {
  const privateKey = String(options.privateKey || "").trim();
  if (!privateKey) {
    throw new Error("signerPrivateKey is required for shared payment signing");
  }

  const paymentHash = buildPaymentHash(params);
  return TronWeb.Trx.signString(paymentHash.replace(/^0x/, ""), privateKey, true);
}

export function normalizePaymentRequestWithProject(project, params = {}) {
  const adapter = createPaymentAdapter({
    chain: project?.chain || "tron",
    network: project?.network || "",
    family: project?.family || project?.chain || "tron",
  });
  return adapter.normalizePaymentRequest(params);
}

export async function signProjectPaymentRequest(project, params = {}) {
  const chain = String(project?.chain || "tron").trim();
  const network = String(project?.network || "").trim();
  const networkConfig = await getChainNetworkConfig(chain, network, {
    includeInactive: false,
    includeSensitive: true,
  });
  if (!networkConfig) {
    throw new Error(`chain/network is disabled in config center for ${chain}/${network}`);
  }
  const signerPrivateKey = String(networkConfig?.signerPrivateKey || networkConfig?.writePrivateKey || "").trim();
  if (!signerPrivateKey) {
    throw new Error(`signerPrivateKey is not configured in chain config center for ${chain}/${network}`);
  }

  const adapter = createPaymentAdapter({
    chain,
    network,
    family: project?.family || project?.chain || "tron",
    signerPrivateKey,
  });
  return adapter.signPaymentRequest(params);
}
