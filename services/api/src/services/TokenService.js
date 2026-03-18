import { TokenOptionModel } from "../models/index.js";
import { tronConfig } from "../config/tron.js";

const TRON_NATIVE_TOKEN_HEX = "410000000000000000000000000000000000000000";
const TRON_USDT_MAINNET_CONTRACT = "TLa2f6VPqDgRE67v1736s7bJ8Ray5wYjU7";

function nowIso() {
  return new Date().toISOString();
}

function defaultTokens() {
  const base = {
    chain: tronConfig.chain,
    network: tronConfig.network,
  };

  return [
    {
      ...base,
      code: "TRX",
      symbol: "TRX",
      name: "TRON",
      contractAddress: TRON_NATIVE_TOKEN_HEX,
      decimals: 6,
      icon: "https://static.tronscan.org/production/logo/trx.png",
      isNative: true,
      status: "active",
      sort: 1,
    },
    {
      ...base,
      code: "USDT",
      symbol: "USDT",
      name: "Tether USD",
      contractAddress: TRON_USDT_MAINNET_CONTRACT,
      decimals: 6,
      icon: "https://static.tronscan.org/production/upload/logo/usdtlogo.png",
      isNative: false,
      // 当前合约仅支持 TRX，默认先以 inactive 配置留档，后续启用即可。
      status: "inactive",
      sort: 2,
    },
  ];
}

export async function ensureDefaultTokenOptions() {
  const now = nowIso();
  for (const token of defaultTokens()) {
    await TokenOptionModel.updateOne(
      { chain: token.chain, network: token.network, code: token.code },
      {
        $setOnInsert: {
          ...token,
          createdAt: now,
        },
        $set: {
          updatedAt: now,
        },
      },
      { upsert: true },
    ).exec();
  }
}

export async function listTokenOptions({ includeInactive = false } = {}) {
  const query = {
    chain: tronConfig.chain,
    network: tronConfig.network,
  };
  if (!includeInactive) query.status = "active";

  return TokenOptionModel.find(query).sort({ sort: 1, code: 1 }).lean().exec();
}

function normalizeTokenInput(value) {
  return String(value || "").trim();
}

export async function resolveSupportedToken({ token, tokenAddress } = {}) {
  const activeTokens = await listTokenOptions({ includeInactive: false });
  const byCode = new Map(activeTokens.map((item) => [String(item.code).toUpperCase(), item]));
  const byAddress = new Map(activeTokens.map((item) => [String(item.contractAddress || "").toLowerCase(), item]));

  const rawToken = normalizeTokenInput(token);
  const rawAddress = normalizeTokenInput(tokenAddress);

  if (!rawToken && !rawAddress) {
    const trx = byCode.get("TRX");
    if (!trx) throw new Error("TRX token option is not configured");
    return trx;
  }

  const tokenByCode = byCode.get(rawToken.toUpperCase());
  if (tokenByCode) return tokenByCode;

  const tokenByAddress = byAddress.get(rawToken.toLowerCase()) || byAddress.get(rawAddress.toLowerCase());
  if (tokenByAddress) return tokenByAddress;

  const available = activeTokens.map((item) => item.code).join(", ");
  throw new Error(`unsupported token, available tokens: ${available || "none"}`);
}
