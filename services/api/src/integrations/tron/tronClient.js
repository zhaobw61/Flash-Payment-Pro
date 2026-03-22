import TronWeb from "tronweb";

let defaultTronWeb = null;
const scopedTronWebCache = new Map();
const DEFAULT_TRON_FULL_HOST = "https://api.trongrid.io";

function buildCacheKey(options = {}) {
  const fullHost = String(options.fullHost || "").trim().toLowerCase();
  const apiKey = String(options.apiKey || "").trim();
  const privateKey = String(options.privateKey || "").trim();
  return `${fullHost}::${apiKey}::${privateKey}`;
}

function buildTronWeb(options = {}) {
  const fullHost = String(options.fullHost || DEFAULT_TRON_FULL_HOST).trim();
  const apiKey = String(options.apiKey || "").trim();
  const privateKey = String(options.privateKey || "").trim();
  const headers = apiKey ? { "TRON-PRO-API-KEY": apiKey } : undefined;

  return new TronWeb.TronWeb({
    fullHost,
    privateKey: privateKey || undefined,
    headers,
  });
}

export function getTronWeb(options = {}) {
  const hasScopedConfig = Boolean(options && Object.keys(options).length > 0);
  if (!hasScopedConfig) {
    if (!defaultTronWeb) {
      defaultTronWeb = buildTronWeb();
    }
    return defaultTronWeb;
  }

  const key = buildCacheKey(options);
  if (!key || key === "::") {
    if (!defaultTronWeb) defaultTronWeb = buildTronWeb();
    return defaultTronWeb;
  }
  const cached = scopedTronWebCache.get(key);
  if (cached) return cached;

  const instance = buildTronWeb(options);
  scopedTronWebCache.set(key, instance);
  return instance;
}

export function hasSigner(options = {}) {
  const privateKey = String(options.privateKey || "").trim();
  return Boolean(privateKey);
}
