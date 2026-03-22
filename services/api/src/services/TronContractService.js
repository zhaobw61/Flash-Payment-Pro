import { getPayTheFlyProAbi } from "../integrations/tron/abiLoader.js";
import { getTronWeb, hasSigner } from "../integrations/tron/tronClient.js";
import { createPaymentAdapter } from "../adapters/index.js";
import { listChainContracts, resolveChainScopeByFamily } from "./ChainConfigService.js";

const TRON_NATIVE_BASE58 = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
const TRON_ZERO_HEX = "410000000000000000000000000000000000000000";
const EVM_ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isUsableContractAddress(value) {
  const input = String(value || "").trim();
  if (!input) return false;
  const lower = input.toLowerCase();
  if (lower === EVM_ZERO_ADDRESS) return false;
  if (lower === TRON_ZERO_HEX) return false;
  if (input === TRON_NATIVE_BASE58) return false;
  return true;
}

async function resolveTronScope({ chain = "", network = "" } = {}) {
  const networkConfig = await resolveChainScopeByFamily("tron", {
    chain,
    network,
    includeInactive: false,
    includeSensitive: true,
  });
  const rpcUrl = String(networkConfig?.rpcUrl || "").trim();
  if (!rpcUrl) {
    throw new Error(`rpcUrl is not configured for ${networkConfig.chain}/${networkConfig.network}`);
  }
  return {
    chain: String(networkConfig.chain || "tron").trim(),
    family: "tron",
    network: String(networkConfig.network || "").trim(),
    chainId: String(networkConfig.chainId || "").trim(),
    rpcUrl,
    apiKey: String(networkConfig.apiKey || "").trim(),
    writePrivateKey: String(networkConfig.writePrivateKey || "").trim(),
    signerPrivateKey: String(networkConfig.signerPrivateKey || "").trim(),
    nativeToken: String(networkConfig.nativeToken || "TRX").trim().toUpperCase(),
  };
}

async function resolveSharedContractAddress(scope, preferredAddress = "", { requireActive = false } = {}) {
  const explicitAddress = String(preferredAddress || "").trim();
  if (isUsableContractAddress(explicitAddress)) return explicitAddress;

  const contracts = await listChainContracts({
    includeInactive: !requireActive,
    chain: scope.chain,
    network: scope.network,
  });
  const sharedCandidates = contracts.filter((item) => String(item.contractType || "") === "shared_payment");
  const activeShared = sharedCandidates.find(
    (item) => String(item.status || "").trim().toLowerCase() === "active" && isUsableContractAddress(item.address),
  );
  if (activeShared) return String(activeShared.address || "").trim();
  if (requireActive) {
    throw new Error(`active shared payment contract is not configured for ${scope.chain}/${scope.network}`);
  }
  const fallbackShared = sharedCandidates.find((item) => isUsableContractAddress(item.address));
  if (fallbackShared) return String(fallbackShared.address || "").trim();

  throw new Error(`shared payment contract is not configured for ${scope.chain}/${scope.network}`);
}

function buildClientOptions(scope, { withSigner = false, privateKey = "" } = {}) {
  const options = {
    fullHost: scope.rpcUrl,
    apiKey: scope.apiKey,
  };
  if (!withSigner) return options;

  const signerPrivateKey = String(privateKey || scope.writePrivateKey || "").trim();
  if (!hasSigner({ privateKey: signerPrivateKey })) {
    throw new Error(`writePrivateKey is not configured in chain config center for ${scope.chain}/${scope.network}`);
  }
  return {
    ...options,
    privateKey: signerPrivateKey,
  };
}

/**
 * 创建合约实例。
 * @param {Array<object>} abi 合约ABI。
 * @param {string} address 合约地址。
 * @param {object} scope 链路作用域。
 * @param {object} [options={}] 客户端选项。
 * @returns {Promise<any>}
 */
async function getContract(abi, address, scope, options = {}) {
  const tronWeb = getTronWeb(buildClientOptions(scope, options));
  return tronWeb.contract(abi, address);
}

/**
 * 调用共享合约只读方法。
 * @param {object|string} input 合约地址或参数对象。
 * @param {string} [method] 方法名。
 * @param {Array<any>} [args=[]] 参数列表。
 * @returns {Promise<any>}
 */
export async function callSharedRead(input, method, args = []) {
  const payload = isPlainObject(input) ? { ...input } : {};
  const scope = await resolveTronScope({
    chain: payload.chain,
    network: payload.network,
  });
  const contractAddress = await resolveSharedContractAddress(
    scope,
    payload.contractAddress || (typeof input === "string" ? input : ""),
  );
  const methodName = String(payload.method || method || "").trim();
  const methodArgs = Array.isArray(payload.args) ? payload.args : args;
  if (!methodName) throw new Error("method is required");

  const contract = await getContract(getPayTheFlyProAbi(), contractAddress, scope);
  const fn = contract?.[methodName];
  if (!fn) throw new Error(`shared method not found: ${methodName}`);
  return fn(...methodArgs).call();
}

/**
 * 调用共享合约支付方法。
 * @param {object} params 交易参数。
 * @returns {Promise<{txid: string}>}
 */
export async function sendSharedPay({
  chain,
  network,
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
  privateKey,
}) {
  const scope = await resolveTronScope({ chain, network });
  const resolvedContractAddress = await resolveSharedContractAddress(scope, contractAddress, {
    requireActive: true,
  });
  const tronPaymentAdapter = createPaymentAdapter({
    chain: scope.chain,
    family: "tron",
    network: scope.network,
  });
  const normalized = tronPaymentAdapter.normalizePaymentRequest({
    contractAddress: resolvedContractAddress,
    projectId,
    recipient,
    token,
    amount,
    serialNo,
    deadline,
  });

  const contract = await getContract(getPayTheFlyProAbi(), normalized.contractAddress, scope, {
    withSigner: true,
    privateKey,
  });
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
    callValue: normalized.request.token === TRON_NATIVE_BASE58 ? Number(callValue || amount || 0) : 0,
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
 * @param {object} [options] 作用域参数。
 * @returns {Promise<{tx: any, info: any}>}
 */
export async function getTransactionInfo(txHash, options = {}) {
  const scope = await resolveTronScope(options);
  const tronWeb = getTronWeb(buildClientOptions(scope));
  const tx = await tronWeb.trx.getTransaction(txHash);
  const info = await tronWeb.trx.getTransactionInfo(txHash);
  return { tx, info, chain: scope.chain, network: scope.network };
}

/**
 * 调用共享合约任意写方法（用于提现/管理类接口）。
 * @param {object} params 交易参数。
 * @returns {Promise<{txid: string}>}
 */
export async function sendSharedMethod({
  chain,
  network,
  contractAddress,
  method,
  args = [],
  callValue = 0,
  feeLimit = 100_000_000,
  privateKey,
}) {
  const scope = await resolveTronScope({ chain, network });
  const resolvedContractAddress = await resolveSharedContractAddress(scope, contractAddress, {
    requireActive: true,
  });
  if (!method) throw new Error("method is required");

  const contract = await getContract(getPayTheFlyProAbi(), resolvedContractAddress, scope, {
    withSigner: true,
    privateKey,
  });
  const fn = contract?.[method];
  if (typeof fn !== "function") throw new Error(`shared method not found: ${method}`);

  const txid = await fn(...args).send({
    callValue: Number(callValue || 0),
    feeLimit: Number(feeLimit || 100_000_000),
    shouldPollResponse: false,
  });
  return { txid };
}
