import { TokenOptionModel } from "../models/index.js";
import { loadTokenOptionsConfig } from "../config/tokenOptions.js";
import { listChainNetworks, resolveChainNetworkScope } from "./ChainConfigService.js";

const TRON_NATIVE_CONTRACT_ADDRESS = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
const TRON_NATIVE_HEX_ADDRESS = "410000000000000000000000000000000000000000";
const EVM_NATIVE_CONTRACT_ADDRESS = "0x0000000000000000000000000000000000000000";

function nowIso() {
  return new Date().toISOString();
}

function normalizeTokenInput(value) {
  return String(value || "").trim();
}

function normalizeChainFamily(value) {
  const family = String(value || "").trim().toLowerCase();
  if (["eth", "ethereum", "bsc", "evm"].includes(family)) return "evm";
  return family;
}

function getDefaultNativeContractAddress(scope = {}) {
  const family = normalizeChainFamily(scope.family || scope.chain);
  if (family === "tron") return TRON_NATIVE_CONTRACT_ADDRESS;
  if (family === "evm") return EVM_NATIVE_CONTRACT_ADDRESS;
  return "";
}

function getDefaultNativeDecimals(scope = {}) {
  const family = normalizeChainFamily(scope.family || scope.chain);
  return family === "tron" ? 6 : 18;
}

function buildNativeTokenProfile(networkConfig = {}, nativeTokenOption = null) {
  const family = normalizeChainFamily(networkConfig.family || networkConfig.chain);
  const code = String(nativeTokenOption?.code || networkConfig.nativeToken || "").trim().toUpperCase();
  const symbol = String(nativeTokenOption?.symbol || code).trim().toUpperCase();
  return {
    code,
    symbol,
    name: String(nativeTokenOption?.name || code || "Native Token").trim(),
    contractAddress: String(nativeTokenOption?.contractAddress || getDefaultNativeContractAddress({ ...networkConfig, family })).trim(),
    decimals: Number(nativeTokenOption?.decimals ?? getDefaultNativeDecimals({ ...networkConfig, family })),
    icon: String(nativeTokenOption?.icon || "").trim(),
    family,
  };
}

function buildNativeAliases(nativeTokenProfile = {}, networkConfig = {}) {
  const aliases = new Set();
  const code = String(nativeTokenProfile.code || "").trim();
  const symbol = String(nativeTokenProfile.symbol || "").trim();
  const contractAddress = String(nativeTokenProfile.contractAddress || "").trim();
  const family = normalizeChainFamily(nativeTokenProfile.family || networkConfig.family || networkConfig.chain);

  if (code) aliases.add(code.toLowerCase());
  if (symbol) aliases.add(symbol.toLowerCase());
  if (contractAddress) aliases.add(contractAddress.toLowerCase());

  if (family === "tron") {
    aliases.add(TRON_NATIVE_CONTRACT_ADDRESS.toLowerCase());
    aliases.add(TRON_NATIVE_HEX_ADDRESS.toLowerCase());
    aliases.add(EVM_NATIVE_CONTRACT_ADDRESS.toLowerCase());
  }

  if (family === "evm") {
    aliases.add(EVM_NATIVE_CONTRACT_ADDRESS.toLowerCase());
  }

  return aliases;
}

function normalizeTokenDoc(item, nativeTokenProfile, nativeAliases) {
  if (!item) return item;
  const itemCode = String(item.code || "").trim().toUpperCase();
  const itemAddress = String(item.contractAddress || "").trim().toLowerCase();
  const isNative = Boolean(item.isNative) || itemCode === nativeTokenProfile.code || nativeAliases.has(itemAddress);
  if (!isNative) return item;
  return {
    ...item,
    code: nativeTokenProfile.code,
    symbol: nativeTokenProfile.symbol,
    isNative: true,
    contractAddress: nativeTokenProfile.contractAddress,
    decimals: nativeTokenProfile.decimals,
    icon: nativeTokenProfile.icon || item.icon || "",
  };
}

function defaultTokens() {
  const tokenConfig = loadTokenOptionsConfig();
  const base = {
    chain: String(tokenConfig.chain || "").trim(),
    network: String(tokenConfig.network || "").trim(),
  };
  return tokenConfig.defaultTokens
    .map((item) => ({
      ...base,
      ...item,
      chain: String(item?.chain || base.chain).trim(),
      network: String(item?.network || base.network).trim(),
    }))
    .filter((item) => item.chain && item.network && item.code);
}

/**
 * ensureDefaultTokenOptions 接口函数。
 * @returns {Promise<any>}
 */
export async function ensureDefaultTokenOptions() {
  const now = nowIso();
  const chainNetworks = await listChainNetworks({ includeInactive: true });

  for (const networkConfig of chainNetworks) {
    const nativeProfile = buildNativeTokenProfile(networkConfig, null);
    if (!nativeProfile.code) continue;
    await TokenOptionModel.updateOne(
      { chain: networkConfig.chain, network: networkConfig.network, code: nativeProfile.code },
      {
        $setOnInsert: {
          chain: networkConfig.chain,
          network: networkConfig.network,
          code: nativeProfile.code,
          symbol: nativeProfile.symbol,
          name: nativeProfile.name,
          decimals: nativeProfile.decimals,
          icon: nativeProfile.icon,
          sort: 1,
          status: "active",
          createdAt: now,
        },
        $set: {
          contractAddress: nativeProfile.contractAddress,
          isNative: true,
          updatedAt: now,
        },
      },
      { upsert: true },
    ).exec();
  }

  for (const token of defaultTokens()) {
    const networkConfig = chainNetworks.find((item) => item.chain === token.chain && item.network === token.network);
    const nativeProfile = buildNativeTokenProfile(networkConfig || token, null);
    const setOnInsert = {
      ...token,
      createdAt: now,
    };
    const forceSet = { updatedAt: now };
    if (String(token.code || "").toUpperCase() === nativeProfile.code) {
      delete setOnInsert.contractAddress;
      delete setOnInsert.isNative;
      forceSet.contractAddress = nativeProfile.contractAddress;
      forceSet.isNative = true;
    }
    await TokenOptionModel.updateOne(
      { chain: token.chain, network: token.network, code: token.code },
      {
        $setOnInsert: setOnInsert,
        $set: forceSet,
      },
      { upsert: true },
    ).exec();
  }
}

/**
 * 列出指定链/网络下的代币配置。
 * @param {object} [options]
 * @param {boolean} [options.includeInactive=false] 是否包含禁用代币。
 * @param {string} [options.chain] 链标识。
 * @param {string} [options.network] 网络标识。
 * @returns {Promise<object[]>}
 */
export async function listTokenOptions({ includeInactive = false, chain, network } = {}) {
  const scope = await resolveChainNetworkScope(chain, network, { includeInactive: true });
  const query = {
    chain: scope.chain,
    network: scope.network,
  };
  if (!includeInactive) query.status = "active";

  const items = await TokenOptionModel.find(query).sort({ sort: 1, code: 1 }).lean().exec();
  const nativeTokenOption = items.find((item) => item.isNative);
  const nativeTokenProfile = buildNativeTokenProfile(scope, nativeTokenOption);
  const nativeAliases = buildNativeAliases(nativeTokenProfile, scope);
  return items.map((item) => normalizeTokenDoc(item, nativeTokenProfile, nativeAliases));
}

/**
 * 解析并校验可用代币（支持 code 或地址）。
 * @param {object} [options]
 * @param {string} [options.token] 代币代码或地址别名。
 * @param {string} [options.tokenAddress] 代币合约地址。
 * @param {string} [options.chain] 链标识。
 * @param {string} [options.network] 网络标识。
 * @returns {Promise<object>} 规范化后的代币配置。
 */
export async function resolveSupportedToken({ token, tokenAddress, chain, network } = {}) {
  const scope = await resolveChainNetworkScope(chain, network, { includeInactive: false });
  const activeTokens = await listTokenOptions({ includeInactive: false, chain: scope.chain, network: scope.network });
  const byCode = new Map(activeTokens.map((item) => [String(item.code).toUpperCase(), item]));
  const byAddress = new Map(activeTokens.map((item) => [String(item.contractAddress || "").toLowerCase(), item]));
  const nativeTokenOption = activeTokens.find((item) => item.isNative);
  const nativeTokenProfile = buildNativeTokenProfile(scope, nativeTokenOption);
  const nativeAliases = buildNativeAliases(nativeTokenProfile, scope);

  const rawToken = normalizeTokenInput(token);
  const rawAddress = normalizeTokenInput(tokenAddress);

  if (!rawToken && !rawAddress) {
    const nativeToken = byCode.get(nativeTokenProfile.code);
    if (!nativeToken) throw new Error("native token option is not configured for current chain/network");
    return nativeToken;
  }

  if (nativeAliases.has(rawToken.toLowerCase()) || nativeAliases.has(rawAddress.toLowerCase())) {
    const nativeToken = byCode.get(nativeTokenProfile.code);
    if (nativeToken) return nativeToken;
  }

  const tokenByCode = byCode.get(rawToken.toUpperCase());
  if (tokenByCode) return tokenByCode;

  const tokenByAddress = byAddress.get(rawToken.toLowerCase()) || byAddress.get(rawAddress.toLowerCase());
  if (tokenByAddress) return tokenByAddress;

  const available = activeTokens.map((item) => item.code).join(", ");
  throw new Error(`unsupported token, available tokens: ${available || "none"}`);
}
