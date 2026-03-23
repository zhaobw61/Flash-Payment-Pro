import TronWeb from "tronweb";

let defaultTronWeb = null;
const scopedTronWebCache = new Map();
const DEFAULT_TRON_FULL_HOST = "https://api.trongrid.io";
const DEFAULT_TRON_OWNER_ADDRESS = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";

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
  const ownerAddress = String(options.ownerAddress || "").trim();
  const headers = apiKey ? { "TRON-PRO-API-KEY": apiKey } : undefined;

  const tronWeb = new TronWeb.TronWeb({
    fullHost,
    privateKey: privateKey || undefined,
    headers,
  });

  // 只读调用时 TronWeb 也需要 owner_address，上默认地址避免触发 owner_address isn't set。
  if (!privateKey) {
    tronWeb.setAddress(ownerAddress || DEFAULT_TRON_OWNER_ADDRESS);
  } else if (ownerAddress) {
    tronWeb.setAddress(ownerAddress);
  }

  return tronWeb;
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
