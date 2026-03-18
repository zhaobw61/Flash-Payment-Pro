import { TokenOptionModel } from "../models/index.js";
import { tronConfig } from "../config/tron.js";
import { loadTokenOptionsConfig } from "../config/tokenOptions.js";

function nowIso() {
  return new Date().toISOString();
}

function normalizeTokenInput(value) {
  return String(value || "").trim();
}

function isNativeTrxAlias(value) {
  const native = loadTokenOptionsConfig().nativeToken;
  const raw = normalizeTokenInput(value);
  if (!raw) return false;
  return native.aliases.map((item) => String(item || "").toLowerCase()).includes(raw.toLowerCase());
}

function normalizeTokenDoc(item) {
  const native = loadTokenOptionsConfig().nativeToken;
  if (!item) return item;
  if (String(item.code || "").toUpperCase() === native.code || isNativeTrxAlias(item.contractAddress)) {
    return {
      ...item,
      code: native.code,
      symbol: native.symbol,
      isNative: true,
      contractAddress: native.contractAddress,
    };
  }
  return item;
}

function defaultTokens() {
  const tokenConfig = loadTokenOptionsConfig();
  const base = {
    chain: tronConfig.chain,
    network: tronConfig.network,
  };
  return tokenConfig.defaultTokens.map((item) => ({ ...base, ...item }));
}

export async function ensureDefaultTokenOptions() {
  const native = loadTokenOptionsConfig().nativeToken;
  const now = nowIso();
  for (const token of defaultTokens()) {
    const setOnInsert = {
      ...token,
      createdAt: now,
    };
    const forceSet = { updatedAt: now };
    if (String(token.code || "").toUpperCase() === native.code) {
      delete setOnInsert.contractAddress;
      delete setOnInsert.isNative;
      forceSet.contractAddress = native.contractAddress;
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

export async function listTokenOptions({ includeInactive = false } = {}) {
  const query = {
    chain: tronConfig.chain,
    network: tronConfig.network,
  };
  if (!includeInactive) query.status = "active";

  const items = await TokenOptionModel.find(query).sort({ sort: 1, code: 1 }).lean().exec();
  return items.map(normalizeTokenDoc);
}

export async function resolveSupportedToken({ token, tokenAddress } = {}) {
  const activeTokens = await listTokenOptions({ includeInactive: false });
  const byCode = new Map(activeTokens.map((item) => [String(item.code).toUpperCase(), item]));
  const byAddress = new Map(activeTokens.map((item) => [String(item.contractAddress || "").toLowerCase(), item]));

  const rawToken = normalizeTokenInput(token);
  const rawAddress = normalizeTokenInput(tokenAddress);

  if (!rawToken && !rawAddress) {
    const trx = byCode.get(loadTokenOptionsConfig().nativeToken.code);
    if (!trx) throw new Error("TRX token option is not configured");
    return trx;
  }

  if (isNativeTrxAlias(rawToken) || isNativeTrxAlias(rawAddress)) {
    const trx = byCode.get(loadTokenOptionsConfig().nativeToken.code);
    if (trx) return trx;
  }

  const tokenByCode = byCode.get(rawToken.toUpperCase());
  if (tokenByCode) return tokenByCode;

  const tokenByAddress = byAddress.get(rawToken.toLowerCase()) || byAddress.get(rawAddress.toLowerCase());
  if (tokenByAddress) return tokenByAddress;

  const available = activeTokens.map((item) => item.code).join(", ");
  throw new Error(`unsupported token, available tokens: ${available || "none"}`);
}
